package com.woncoin.common.integration;

import com.woncoin.common.logging.LogFields;
import java.time.Duration;
import java.time.Instant;
import java.util.EnumMap;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

// outbox의 PENDING 편지를 상대 서비스에 보낸다. 여러 서버에서 동시에 돌지 않게 하는 잠금(ShedLock)은 부르는 쪽이 건다.
// 보내기는 트랜잭션 밖에서 하고, 결과 기록만 행마다 짧은 트랜잭션으로 한다. 응답을 기다리는 동안 DB 잠금을 잡지 않으려는 것이다.
// 같은 aggregate는 앞 편지가 PENDING이면 뒤 편지를 보내지 않는다. 받는 쪽이 상태 전이를 확인하지만, 순서가 뒤바뀌는 경우를 줄인다.
// 앞뒤는 저장 순서(delivery_order, 자동 증가)로 정한다. 생성 시각은 같을 수 있고 UUID에는 순서가 없다.
// 한 번 실행은 batchTimeLimit을 넘기면 남은 편지를 다음 주기로 미룬다. 잠금 최대 시간 안에 끝나야 다른 서버가 같은 편지를 함께 보내지 않는다.
// 조회와 결과 기록은 트랜잭션마다 lock_timeout·statement_timeout을 dbTimeout으로 건다. 행이 다른 트랜잭션에 잠겨도 무한히 기다리지 않는다.
// 결과 기록이 시간 초과로 실패하면 그 실행은 예외로 끝나고 행은 PENDING 그대로라, 다음 주기에 같은 eventId로 다시 보낸다(받는 쪽 inbox가 중복을 거른다).
// 시각은 모두 DB 시각(now())이다. next_attempt_at 기본값도 DB 시각이라 앱 서버 시계가 어긋나도 비교가 맞는다.
// 주기마다 도는 작업이라 보낼 편지가 없는 실행은 로그를 남기지 않는다. 편지의 id는 받는 쪽 inbox의 eventId와 같은 값이다.
@Slf4j
public class OutboxRelay {

  private static final Pattern SCHEMA = Pattern.compile("[a-z][a-z0-9_]{0,62}");

  private final String schema;
  private final JdbcClient jdbc;
  private final TransactionTemplate transaction;
  private final ObjectMapper mapper;
  private final RelaySettings settings;
  private final Set<String> eventTypes;
  private final EventSender sender;
  private final String selectSql;
  private final String deliveredSql;
  private final String retrySql;
  private final String failedSql;
  private final String timeoutSql;

  public OutboxRelay(
      String schema,
      JdbcClient jdbc,
      TransactionTemplate transaction,
      ObjectMapper mapper,
      RelaySettings settings,
      Set<String> eventTypes,
      EventSender sender) {
    if (schema == null || !SCHEMA.matcher(schema).matches()) {
      throw new IllegalArgumentException("schema must be a lowercase SQL identifier");
    }
    if (eventTypes == null || eventTypes.isEmpty()) {
      throw new IllegalArgumentException("eventTypes must not be empty");
    }
    this.schema = schema;
    this.jdbc = jdbc;
    this.transaction = transaction;
    this.mapper = mapper;
    this.settings = settings;
    this.eventTypes = Set.copyOf(eventTypes);
    this.sender = sender;
    long millis = settings.dbTimeout().toMillis();
    this.timeoutSql =
        "SET LOCAL lock_timeout = '"
            + millis
            + "ms'; SET LOCAL statement_timeout = '"
            + millis
            + "ms'";
    String table = "\"" + schema + "\".integration_outboxes";
    this.selectSql =
        "SELECT o.id, o.event_type, o.aggregate_id, o.payload::text AS payload, o.created_at,"
            + " o.attempt_count FROM "
            + table
            + " o WHERE o.status = 'PENDING' AND o.event_type IN (:types)"
            + " AND o.next_attempt_at <= now()"
            + " AND NOT EXISTS (SELECT 1 FROM "
            + table
            + " p WHERE p.status = 'PENDING' AND p.event_type IN (:types)"
            + " AND p.aggregate_id = o.aggregate_id AND p.delivery_order < o.delivery_order)"
            + " ORDER BY o.delivery_order LIMIT :limit";
    String guard = " WHERE id = :id AND status = 'PENDING' AND attempt_count = :attempts";
    this.deliveredSql =
        "UPDATE "
            + table
            + " SET status = 'DELIVERED', delivered_at = now(), attempt_count = attempt_count + 1,"
            + " last_error_code = NULL"
            + guard;
    this.retrySql =
        "UPDATE "
            + table
            + " SET attempt_count = attempt_count + 1,"
            + " next_attempt_at = now() + :backoffMillis * interval '1 millisecond',"
            + " last_error_code = :code"
            + guard;
    this.failedSql =
        "UPDATE "
            + table
            + " SET status = 'FAILED', attempt_count = attempt_count + 1, last_error_code = :code"
            + guard;
  }

  public void deliverDue() {
    if (!sender.ready()) {
      return;
    }
    long started = System.nanoTime();
    long deadline = started + settings.batchTimeLimit().toNanos();
    List<Pending> due = due();
    if (due.isEmpty()) {
      return;
    }
    log.info("편지 전달 배치 시작: schema={}, due={}", schema, due.size());
    var counts = new EnumMap<Recorded, Integer>(Recorded.class);
    try {
      for (Pending pending : due) {
        if (System.nanoTime() - deadline >= 0) {
          log.warn("배치 실행 시간 상한을 넘어 남은 편지는 다음 주기에 보낸다: nextEventId={}", pending.id());
          return;
        }
        try (var ignored = MDC.putCloseable(LogFields.EVENT_ID, pending.id().toString())) {
          DeliveryResult result = send(pending);
          Recorded recorded =
              transaction.execute(status -> {
                limitDbWait();
                return record(pending, result);
              });
          counts.merge(recorded, 1, Integer::sum);
        }
      }
    } finally {
      log.info(
          "편지 전달 배치 종료: schema={}, due={}, delivered={}, retried={}, failed={}, skipped={},"
              + " durationMs={}",
          schema,
          due.size(),
          counts.getOrDefault(Recorded.DELIVERED, 0),
          counts.getOrDefault(Recorded.RETRIED, 0),
          counts.getOrDefault(Recorded.FAILED, 0),
          counts.getOrDefault(Recorded.SKIPPED, 0),
          Duration.ofNanos(System.nanoTime() - started).toMillis());
    }
  }

  private void limitDbWait() {
    jdbc.sql(timeoutSql).update();
  }

  private List<Pending> due() {
    return transaction.execute(status -> {
      limitDbWait();
      return dueInTransaction();
    });
  }

  private List<Pending> dueInTransaction() {
    return jdbc.sql(selectSql)
        .param("types", eventTypes)
        .param("limit", settings.batchSize())
        .query((row, index) ->
            new Pending(
                row.getObject("id", UUID.class),
                row.getString("event_type"),
                row.getString("aggregate_id"),
                row.getString("payload"),
                row.getTimestamp("created_at").toInstant(),
                row.getInt("attempt_count")))
        .list();
  }

  // 보내는 쪽 구현이 예외를 던져도 다른 편지 처리를 멈추지 않도록 재시도로 남긴다.
  private DeliveryResult send(Pending pending) {
    try {
      return sender.send(
          new IntegrationEvent(
              pending.id(),
              pending.eventType(),
              pending.aggregateId(),
              pending.createdAt(),
              mapper.readTree(pending.payload())));
    } catch (RuntimeException e) {
      log.error(
          "편지 보내기 중 예상하지 못한 오류: eventId={}, eventType={}, cause={}",
          pending.id(),
          pending.eventType(),
          e.getClass().getSimpleName());
      return DeliveryResult.retry("UNEXPECTED_" + e.getClass().getSimpleName());
    }
  }

  private Recorded record(Pending pending, DeliveryResult result) {
    int attempts = pending.attempts() + 1;
    boolean exhausted = attempts >= settings.maxAttempts();
    int updated =
        switch (result.outcome()) {
          case DELIVERED ->
              jdbc.sql(deliveredSql)
                  .param("id", pending.id())
                  .param("attempts", pending.attempts())
                  .update();
          case RETRY -> exhausted ? fail(pending, result) : retry(pending, result, attempts);
          case REJECTED -> fail(pending, result);
        };
    if (updated == 0) {
      log.warn("편지 상태가 다른 곳에서 바뀌어 결과를 기록하지 않았다: eventId={}", pending.id());
      return Recorded.SKIPPED;
    }
    return switch (result.outcome()) {
      case DELIVERED -> Recorded.DELIVERED;
      case RETRY -> exhausted ? Recorded.FAILED : Recorded.RETRIED;
      case REJECTED -> Recorded.FAILED;
    };
  }

  private int retry(Pending pending, DeliveryResult result, int attempts) {
    log.warn(
        "편지 보내기 실패, 다시 시도한다: eventId={}, eventType={}, attempts={}, code={}",
        pending.id(),
        pending.eventType(),
        attempts,
        result.errorCode());
    return jdbc.sql(retrySql)
        .param("backoffMillis", settings.backoffAfter(attempts).toMillis())
        .param("code", result.errorCode())
        .param("id", pending.id())
        .param("attempts", pending.attempts())
        .update();
  }

  private int fail(Pending pending, DeliveryResult result) {
    log.error(
        "편지를 FAILED로 보관한다: eventId={}, eventType={}, attempts={}, code={}",
        pending.id(),
        pending.eventType(),
        pending.attempts() + 1,
        result.errorCode());
    return jdbc.sql(failedSql)
        .param("code", result.errorCode())
        .param("id", pending.id())
        .param("attempts", pending.attempts())
        .update();
  }

  private enum Recorded {
    DELIVERED,
    RETRIED,
    FAILED,
    SKIPPED
  }

  private record Pending(
      UUID id,
      String eventType,
      String aggregateId,
      String payload,
      Instant createdAt,
      int attempts) {}
}
