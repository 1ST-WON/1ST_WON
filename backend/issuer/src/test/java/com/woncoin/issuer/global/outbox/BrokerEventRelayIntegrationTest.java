package com.woncoin.issuer.global.outbox;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.assertj.core.api.Assertions.tuple;

import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.jayway.jsonpath.JsonPath;
import com.woncoin.common.integration.OutboxRelay;
import com.woncoin.common.logging.LogFields;
import com.woncoin.issuer.global.client.FakeBroker.Recorded;
import com.woncoin.issuer.global.support.BrokerIntegrationTestSupport;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import net.javacrumbs.shedlock.core.DefaultLockingTaskExecutor;
import net.javacrumbs.shedlock.core.LockConfiguration;
import net.javacrumbs.shedlock.core.LockProvider;
import net.javacrumbs.shedlock.core.LockingTaskExecutor;
import net.javacrumbs.shedlock.provider.jdbctemplate.JdbcTemplateLockProvider;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

class BrokerEventRelayIntegrationTest extends BrokerIntegrationTestSupport {

  private static final String EVENTS = "/api/v1/internal/issuer/events";
  private static final int MAX_ATTEMPTS = 10;

  @Autowired private BrokerEventRelay relay;
  @Autowired private OutboxRelay brokerOutboxRelay;
  @Autowired private DataSource dataSource;
  @Autowired private JdbcTemplate issuerJdbc;

  @Test
  void 보내기에_성공하면_봉투_한_통을_Broker_내부_POST로_보내고_DELIVERED가_된다() {
    // given
    BROKER.reply(EVENTS, 202, "application/json", "{}");
    UUID id =
        insert(
            "COMPANY_REGISTRATION_REQUESTED",
            "company-1",
            "{\"companyId\":\"company-1\",\"name\":\"원코인\"}");

    // when
    relay.deliver();

    // then
    List<Recorded> requests = BROKER.requests();
    assertThat(requests).hasSize(1);
    Recorded request = requests.get(0);
    assertThat(request.method()).isEqualTo("POST");
    assertThat(request.path()).isEqualTo(EVENTS);
    assertThat(request.authorization()).isEqualTo("Bearer " + SERVICE_TOKEN);
    assertThat(request.contentType()).startsWith("application/json");
    Map<String, Object> envelope = JsonPath.read(request.body(), "$");
    assertThat(envelope)
        .containsOnlyKeys("eventId", "eventType", "aggregateId", "occurredAt", "payload")
        .containsEntry("eventId", id.toString())
        .containsEntry("eventType", "COMPANY_REGISTRATION_REQUESTED")
        .containsEntry("aggregateId", "company-1");
    Timestamp createdAt = (Timestamp) row(id).get("created_at");
    assertThat(Instant.parse((String) envelope.get("occurredAt"))).isEqualTo(createdAt.toInstant());
    assertThat(JsonPath.<Map<String, Object>>read(request.body(), "$.payload"))
        .containsExactlyInAnyOrderEntriesOf(Map.of("companyId", "company-1", "name", "원코인"));
    assertThat(row(id))
        .containsEntry("status", "DELIVERED")
        .containsEntry("attempt_count", 1)
        .containsEntry("last_error_code", null);
    assertThat(row(id).get("delivered_at")).isNotNull();
  }

  @ParameterizedTest
  @ValueSource(ints = {500, 503, 429})
  void 일시_장애면_PENDING으로_남고_다음_시도_시각이_미래이며_시각이_되기_전에는_다시_보내지_않는다(int status) {
    // given
    BROKER.reply(EVENTS, status, null, "");
    UUID id = insert("PROJECT_REVIEW_REQUESTED", "project-1", "{}");

    // when
    relay.deliver();
    relay.deliver();

    // then
    assertThat(BROKER.requests()).hasSize(1);
    assertThat(row(id))
        .containsEntry("status", "PENDING")
        .containsEntry("attempt_count", 1)
        .containsEntry("last_error_code", "HTTP_" + status)
        .containsEntry("delivered_at", null);
    assertThat(
            issuerJdbc.queryForObject(
                "SELECT next_attempt_at > now() FROM issuer.integration_outboxes WHERE id = ?",
                Boolean.class,
                id))
        .isTrue();
  }

  @Test
  void 장애_뒤_Broker가_회복되면_다음_시도에서_DELIVERED가_된다() {
    // given
    BROKER.reply(EVENTS, 503, null, "");
    UUID id = insert("PROJECT_REVIEW_REQUESTED", "project-1", "{}");
    relay.deliver();
    BROKER.reply(EVENTS, 200, "application/json", "{}");
    makeDue(id);

    // when
    relay.deliver();

    // then
    assertThat(BROKER.requests()).hasSize(2);
    assertThat(row(id))
        .containsEntry("status", "DELIVERED")
        .containsEntry("attempt_count", 2)
        .containsEntry("last_error_code", null);
  }

  @Test
  void 응답이_읽기_시간_초과보다_늦으면_재시도로_남는다() {
    // given
    BROKER.delayed(EVENTS, Duration.ofMillis(800), "{}");
    UUID id = insert("PROJECT_REVIEW_REQUESTED", "project-1", "{}");

    // when
    relay.deliver();

    // then
    assertThat(row(id)).containsEntry("status", "PENDING").containsEntry("attempt_count", 1);
    assertThat((String) row(id).get("last_error_code")).startsWith("IO_");
  }

  @Test
  void 열_번째_시도까지_실패하면_FAILED로_보관하고_더_보내지_않는다() {
    // given
    BROKER.reply(EVENTS, 503, null, "");
    UUID id = insert("PROJECT_REVIEW_REQUESTED", "project-1", "{}");
    for (int attempt = 1; attempt < MAX_ATTEMPTS; attempt++) {
      relay.deliver();
      makeDue(id);
    }

    // when
    relay.deliver();
    makeDue(id);
    relay.deliver();

    // then
    assertThat(BROKER.requests()).hasSize(MAX_ATTEMPTS);
    assertThat(row(id))
        .containsEntry("status", "FAILED")
        .containsEntry("attempt_count", MAX_ATTEMPTS)
        .containsEntry("last_error_code", "HTTP_503")
        .containsEntry("delivered_at", null);
  }

  @ParameterizedTest
  @ValueSource(ints = {400, 401, 403, 404, 409, 302})
  void 다시_보내도_소용없는_응답이면_한_번에_FAILED가_된다(int status) {
    // given
    BROKER.reply(EVENTS, status, null, "");
    UUID id = insert("PROJECT_REVIEW_REQUESTED", "project-1", "{}");

    // when
    relay.deliver();
    makeDue(id);
    relay.deliver();

    // then
    assertThat(BROKER.requests()).hasSize(1);
    assertThat(row(id))
        .containsEntry("status", "FAILED")
        .containsEntry("attempt_count", 1)
        .containsEntry("last_error_code", "HTTP_" + status);
  }

  @Test
  void 같은_aggregate의_앞_편지가_PENDING이면_뒤_편지는_건너뛰고_다른_aggregate는_보낸다() {
    // given
    BROKER.reply(EVENTS, 503, null, "");
    UUID first = insertAt("PROJECT_REVIEW_REQUESTED", "project-a", "-3 seconds");
    UUID second = insertAt("PROJECT_REVIEW_SUPPLEMENTED", "project-a", "-2 seconds");
    UUID other = insertAt("PROJECT_REVIEW_REQUESTED", "project-b", "-1 seconds");

    // when
    relay.deliver();
    List<String> failedRound = sentEventIds();
    BROKER.reset();
    BROKER.reply(EVENTS, 200, "application/json", "{}");
    makeDue(first);
    makeDue(other);
    relay.deliver();
    List<String> recoveredRound = sentEventIds();
    BROKER.reset();
    BROKER.reply(EVENTS, 200, "application/json", "{}");
    relay.deliver();
    List<String> lastRound = sentEventIds();

    // then
    assertThat(failedRound).containsExactly(first.toString(), other.toString());
    assertThat(recoveredRound).containsExactly(first.toString(), other.toString());
    assertThat(lastRound).containsExactly(second.toString());
    assertThat(List.of(row(first), row(second), row(other)))
        .allSatisfy(row -> assertThat(row).containsEntry("status", "DELIVERED"));
  }

  @Test
  void 앞_편지가_FAILED면_뒤_편지를_막지_않는다() {
    // given
    BROKER.reply(EVENTS, 400, null, "");
    UUID first = insertAt("PROJECT_REVIEW_REQUESTED", "project-a", "-2 seconds");
    relay.deliver();
    BROKER.reply(EVENTS, 200, "application/json", "{}");
    UUID second = insertAt("PROJECT_REVIEW_SUPPLEMENTED", "project-a", "-1 seconds");

    // when
    relay.deliver();

    // then
    assertThat(row(first)).containsEntry("status", "FAILED");
    assertThat(row(second)).containsEntry("status", "DELIVERED");
  }

  @Test
  void 보낼_종류가_아닌_행은_읽지도_바꾸지도_않는다() {
    // given
    BROKER.reply(EVENTS, 200, "application/json", "{}");
    UUID local = insert("LOCAL_JOB", "project-1", "{}");
    UUID inbound = insert("COMPANY_REGISTRATION_DECIDED", "company-1", "{}");

    // when
    relay.deliver();

    // then
    assertThat(BROKER.requests()).isEmpty();
    assertThat(List.of(row(local), row(inbound)))
        .allSatisfy(row ->
            assertThat(row)
                .containsEntry("status", "PENDING")
                .containsEntry("attempt_count", 0)
                .containsEntry("last_error_code", null));
  }

  @Test
  void 전달기를_동시에_두_번_실행해도_Broker는_한_번만_받는다() throws Exception {
    // given
    BROKER.delayed(EVENTS, Duration.ofMillis(200), "{}");
    UUID id = insert("PROJECT_REVIEW_REQUESTED", "project-1", "{}");
    CountDownLatch start = new CountDownLatch(1);
    ExecutorService executor = Executors.newFixedThreadPool(2);

    // when
    try {
      List<Future<?>> runs =
          List.of(
              executor.submit(() -> awaitAndDeliver(start)),
              executor.submit(() -> awaitAndDeliver(start)));
      start.countDown();
      for (Future<?> run : runs) {
        run.get(10, TimeUnit.SECONDS);
      }
    } finally {
      executor.shutdownNow();
    }

    // then
    assertThat(BROKER.requests()).hasSize(1);
    assertThat(row(id)).containsEntry("status", "DELIVERED").containsEntry("attempt_count", 1);
    assertThat(
            issuerJdbc.queryForObject(
                "SELECT count(*) FROM issuer.shedlock WHERE name = 'issuer-outbox-relay'",
                Integer.class))
        .isEqualTo(1);
  }

  @Test
  void 생성_시각이_같고_뒤_편지의_UUID가_더_작아도_저장_순서대로_보낸다() {
    // given
    BROKER.reply(EVENTS, 200, "application/json", "{}");
    UUID otherFirst = insertWithId("ffffffff-ffff-4fff-8fff-fffffffffffe", "project-b");
    UUID first = insertWithId("ffffffff-ffff-4fff-8fff-ffffffffffff", "project-a");
    UUID second = insertWithId("00000000-0000-4000-8000-000000000001", "project-a");
    UUID otherSecond = insertWithId("00000000-0000-4000-8000-000000000002", "project-c");

    // when
    relay.deliver();
    List<String> firstRound = sentEventIds();
    BROKER.reset();
    BROKER.reply(EVENTS, 200, "application/json", "{}");
    relay.deliver();
    List<String> secondRound = sentEventIds();

    // then
    assertThat(firstRound)
        .containsExactly(otherFirst.toString(), first.toString(), otherSecond.toString());
    assertThat(secondRound).containsExactly(second.toString());
  }

  @Test
  void 배치_시간_상한을_넘기면_남은_편지는_보내지_않고_시도_횟수도_그대로다() {
    // given
    BROKER.delayed(EVENTS, Duration.ofMillis(200), "{}");
    List<UUID> ids =
        List.of(
            insertAt("PROJECT_REVIEW_REQUESTED", "project-a", "-3 seconds"),
            insertAt("PROJECT_REVIEW_REQUESTED", "project-b", "-2 seconds"),
            insertAt("PROJECT_REVIEW_REQUESTED", "project-c", "-1 seconds"));

    // when
    relay.deliver();

    // then
    List<String> sent = sentEventIds();
    assertThat(sent).isNotEmpty().hasSizeLessThan(ids.size());
    for (UUID id : ids) {
      if (sent.contains(id.toString())) {
        assertThat(row(id)).containsEntry("status", "DELIVERED");
      } else {
        assertThat(row(id)).containsEntry("status", "PENDING").containsEntry("attempt_count", 0);
      }
    }
    assertThat(ids.get(ids.size() - 1).toString()).isNotIn(sent);
  }

  @Test
  void 서로_다른_잠금_제공자로_두_서버가_동시에_돌아도_Broker는_한_번만_받는다() throws Exception {
    // given
    BROKER.delayed(EVENTS, Duration.ofMillis(200), "{}");
    UUID id = insert("PROJECT_REVIEW_REQUESTED", "project-1", "{}");
    List<LockingTaskExecutor> servers =
        List.of(
            new DefaultLockingTaskExecutor(lockProvider()),
            new DefaultLockingTaskExecutor(lockProvider()));
    CountDownLatch start = new CountDownLatch(1);
    ExecutorService executor = Executors.newFixedThreadPool(2);

    // when
    try {
      List<Future<?>> runs =
          servers.stream()
              .<Future<?>>map(server ->
                  executor.submit(() -> {
                    awaitStart(start);
                    server.executeWithLock(
                        (Runnable) brokerOutboxRelay::deliverDue,
                        new LockConfiguration(
                            Instant.now(),
                            "issuer-outbox-relay",
                            Duration.ofMinutes(5),
                            Duration.ZERO));
                  }))
              .toList();
      start.countDown();
      for (Future<?> run : runs) {
        run.get(10, TimeUnit.SECONDS);
      }
    } finally {
      executor.shutdownNow();
    }

    // then
    assertThat(BROKER.requests()).hasSize(1);
    assertThat(row(id)).containsEntry("status", "DELIVERED").containsEntry("attempt_count", 1);
  }

  @Test
  void DELIVERED_기록이_실패하면_다음_주기에_같은_eventId로_다시_보낸다() throws Exception {
    // given
    BROKER.reply(EVENTS, 200, "application/json", "{}");
    UUID id = insert("PROJECT_REVIEW_REQUESTED", "project-1", "{}");
    ADMIN_JDBC.execute(
        "CREATE FUNCTION issuer.test_fail_outbox_update() RETURNS trigger LANGUAGE plpgsql"
            + " AS $$ BEGIN RAISE EXCEPTION 'test failure'; END $$");
    ADMIN_JDBC.execute(
        "CREATE TRIGGER test_fail_outbox_update BEFORE UPDATE ON issuer.integration_outboxes"
            + " FOR EACH ROW EXECUTE FUNCTION issuer.test_fail_outbox_update()");

    // when
    Throwable failed;
    try {
      failed = catchThrowable(relay::deliver);
    } finally {
      ADMIN_JDBC.execute("DROP TRIGGER test_fail_outbox_update ON issuer.integration_outboxes");
      ADMIN_JDBC.execute("DROP FUNCTION issuer.test_fail_outbox_update()");
    }
    Map<String, Object> afterFailure = row(id);
    relay.deliver();

    // then
    assertThat(failed).isNotNull();
    assertThat(afterFailure).containsEntry("status", "PENDING").containsEntry("attempt_count", 0);
    assertThat(sentEventIds()).containsExactly(id.toString(), id.toString());
    assertThat(row(id)).containsEntry("status", "DELIVERED").containsEntry("attempt_count", 1);
  }

  @Test
  void 다른_트랜잭션이_편지_행을_잠그면_결과_기록이_DB_대기_상한_안에_실패하고_잠금을_풀며_다음_주기에_같은_eventId로_다시_보낸다()
      throws Exception {
    // given
    BROKER.reply(EVENTS, 200, "application/json", "{}");
    UUID id = insert("PROJECT_REVIEW_REQUESTED", "project-1", "{}");
    Throwable failed;
    Duration elapsed;

    // when
    try (Connection holder = ADMIN_JDBC.getDataSource().getConnection()) {
      holder.setAutoCommit(false);
      try (PreparedStatement lock =
          holder.prepareStatement(
              "SELECT 1 FROM issuer.integration_outboxes WHERE id = ? FOR UPDATE")) {
        lock.setObject(1, id);
        lock.executeQuery().close();
        long started = System.nanoTime();
        failed = catchThrowable(relay::deliver);
        elapsed = Duration.ofNanos(System.nanoTime() - started);
      } finally {
        holder.rollback();
      }
    }
    Map<String, Object> afterTimeout = row(id);
    boolean lockReleased =
        issuerJdbc.queryForObject(
            "SELECT lock_until <= timezone('utc', now()) FROM issuer.shedlock"
                + " WHERE name = 'issuer-outbox-relay'",
            Boolean.class);
    relay.deliver();

    // then
    assertThat(failed).isNotNull();
    assertThat(elapsed).isLessThan(Duration.ofSeconds(3));
    assertThat(lockReleased).isTrue();
    assertThat(afterTimeout).containsEntry("status", "PENDING").containsEntry("attempt_count", 0);
    assertThat(sentEventIds()).containsExactly(id.toString(), id.toString());
    assertThat(row(id)).containsEntry("status", "DELIVERED").containsEntry("attempt_count", 1);
  }

  @Test
  void 결과_기록이_실패한_뒤에도_다음_편지_로그의_eventId는_그_편지의_것이다() {
    // given
    BROKER.reply(EVENTS, 503, "application/json", "{}");
    UUID first = insertAt("PROJECT_REVIEW_REQUESTED", "project-1", "-2 seconds");
    UUID second = insertAt("PROJECT_REVIEW_REQUESTED", "project-2", "-1 seconds");
    ADMIN_JDBC.execute(
        "CREATE FUNCTION issuer.test_fail_first_update() RETURNS trigger LANGUAGE plpgsql AS $$"
            + " BEGIN IF OLD.id = '"
            + first
            + "' THEN RAISE EXCEPTION 'test failure'; END IF; RETURN NEW; END $$");
    ADMIN_JDBC.execute(
        "CREATE TRIGGER test_fail_first_update BEFORE UPDATE ON issuer.integration_outboxes"
            + " FOR EACH ROW EXECUTE FUNCTION issuer.test_fail_first_update()");
    var logs = new MdcCapturingAppender();
    var logger = (ch.qos.logback.classic.Logger) LoggerFactory.getLogger(OutboxRelay.class);
    logger.addAppender(logs);
    logs.start();

    // when
    Throwable failed;
    String leftover;
    try {
      try {
        failed = catchThrowable(relay::deliver);
        leftover = MDC.get(LogFields.EVENT_ID);
      } finally {
        ADMIN_JDBC.execute("DROP TRIGGER test_fail_first_update ON issuer.integration_outboxes");
        ADMIN_JDBC.execute("DROP FUNCTION issuer.test_fail_first_update()");
      }
      relay.deliver();
    } finally {
      logger.detachAppender(logs);
    }

    // then
    assertThat(failed).isNotNull();
    assertThat(leftover).isNull();
    List<ILoggingEvent> retries =
        logs.list.stream().filter(event -> event.getMessage().startsWith("편지 보내기 실패")).toList();
    assertThat(retries)
        .extracting(
            event -> event.getArgumentArray()[0].toString(),
            event -> event.getMDCPropertyMap().get(LogFields.EVENT_ID))
        .containsExactly(
            tuple(first.toString(), first.toString()),
            tuple(first.toString(), first.toString()),
            tuple(second.toString(), second.toString()));
    assertThat(logs.list)
        .filteredOn(event -> event.getMessage().startsWith("편지 전달 배치"))
        .allSatisfy(event -> assertThat(event.getMDCPropertyMap()).doesNotContainKey("eventId"));
  }

  // 로그 이벤트의 MDC는 처음 읽을 때 복사되므로 남기는 순간에 고정해야 그때의 값을 볼 수 있다.
  private static final class MdcCapturingAppender extends ListAppender<ILoggingEvent> {
    @Override
    protected void append(ILoggingEvent event) {
      event.prepareForDeferredProcessing();
      super.append(event);
    }
  }

  private LockProvider lockProvider() {
    return new JdbcTemplateLockProvider(
        JdbcTemplateLockProvider.Configuration.builder()
            .withJdbcTemplate(new JdbcTemplate(dataSource))
            .withTableName("issuer.shedlock")
            .usingDbTime()
            .build());
  }

  private static void awaitStart(CountDownLatch start) {
    try {
      start.await(5, TimeUnit.SECONDS);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new IllegalStateException(e);
    }
  }

  // 생성 시각을 모두 같게 넣어 created_at·id로는 저장 순서를 알 수 없게 한다.
  private UUID insertWithId(String id, String aggregateId) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.integration_outboxes (id, event_type, aggregate_id, payload, created_at)"
            + " VALUES (?::uuid, 'PROJECT_REVIEW_REQUESTED', ?, '{}', '2026-12-01T00:00:00Z')"
            + " RETURNING id",
        UUID.class,
        id,
        aggregateId);
  }

  private void awaitAndDeliver(CountDownLatch start) {
    try {
      start.await(5, TimeUnit.SECONDS);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new IllegalStateException(e);
    }
    relay.deliver();
  }

  private UUID insert(String eventType, String aggregateId, String payload) {
    return issuerJdbc.queryForObject(
        "INSERT INTO issuer.integration_outboxes (event_type, aggregate_id, payload)"
            + " VALUES (?, ?, CAST(? AS jsonb)) RETURNING id",
        UUID.class,
        eventType,
        aggregateId,
        payload);
  }

  // 같은 트랜잭션 시각이 아닌 서로 다른 생성 시각을 줘야 aggregate 안의 순서가 정해진다.
  private UUID insertAt(String eventType, String aggregateId, String offset) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.integration_outboxes (event_type, aggregate_id, payload, created_at)"
            + " VALUES (?, ?, '{}', now() + CAST(? AS interval)) RETURNING id",
        UUID.class,
        eventType,
        aggregateId,
        offset);
  }

  // 백오프 시간을 실제로 기다리지 않고 다음 시도 시각이 지난 것으로 만든다.
  private static void makeDue(UUID id) {
    ADMIN_JDBC.update(
        "UPDATE issuer.integration_outboxes SET next_attempt_at = now() - interval '1 second'"
            + " WHERE id = ?",
        id);
  }

  private Map<String, Object> row(UUID id) {
    return issuerJdbc.queryForMap(
        "SELECT status, attempt_count, last_error_code, delivered_at, created_at"
            + " FROM issuer.integration_outboxes WHERE id = ?",
        id);
  }

  private static List<String> sentEventIds() {
    return BROKER.requests().stream()
        .map(request -> JsonPath.<String>read(request.body(), "$.eventId"))
        .toList();
  }
}
