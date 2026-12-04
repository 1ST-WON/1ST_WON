package com.woncoin.issuer.global.support;

import com.woncoin.common.support.PostgresIntegrationSupport;
import com.woncoin.issuer.global.security.TestTokens;
import java.util.concurrent.Callable;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@SpringBootTest(properties = "jwt.secret=" + TestTokens.SECRET)
@AutoConfigureMockMvc
@Import(TestClockConfig.class)
public abstract class IntegrationTestSupport extends PostgresIntegrationSupport {

  // 모든 통합 테스트가 같은 값을 넣어야 Broker 수신 경로 때문에 스프링 컨텍스트가 늘지 않는다.
  protected static final String BROKER_EVENT_TOKEN = "test-only-broker-issuer-token-0123456789";

  @DynamicPropertySource
  static void datasource(DynamicPropertyRegistry registry) {
    registry.add("spring.datasource.url", () -> jdbcUrl() + "?currentSchema=issuer");
    registry.add("spring.datasource.username", () -> ISSUER_USER);
    registry.add("spring.datasource.password", () -> ISSUER_PASSWORD);
    registry.add(
        "spring.datasource.hikari.connection-init-sql",
        () -> "SET lock_timeout = '5s'; SET statement_timeout = '5s'");
    // 전달기는 테스트가 직접 부른다. 주기 실행이 끼면 outbox 행이 테스트 도중에 바뀐다.
    registry.add("issuer.outbox.relay.enabled", () -> "false");
    registry.add("BROKER_ISSUER_SERVICE_TOKEN", () -> BROKER_EVENT_TOKEN);
  }

  // issuer_user에는 DELETE 권한이 없어서 정리는 컨테이너 관리자 계정으로 한다.
  // shedlock은 비우지 않는다. ShedLock은 한 번 만든 잠금 행이 있다고 기억해 UPDATE만 하므로, 행이 사라지면 잠금을 못 잡는다.
  @BeforeEach
  void useSystemTime() {
    TestClock.INSTANCE.useSystemTime();
  }

  @BeforeEach
  void truncateTables() {
    ADMIN_JDBC.execute(
        "TRUNCATE issuer.users, issuer.companies, issuer.idempotency_records,"
            + " issuer.integration_outboxes, issuer.integration_inboxes"
            + " RESTART IDENTITY CASCADE");
  }

  // 스파이 빈을 쓰면 스프링 컨텍스트가 하나 더 생겨서, 편지 저장 실패는 DB 트리거로 만든다.
  protected static <T> T failingOutboxInserts(Callable<T> action) throws Exception {
    ADMIN_JDBC.execute(
        "CREATE FUNCTION issuer.test_fail_outbox_insert() RETURNS trigger LANGUAGE plpgsql"
            + " AS $$ BEGIN RAISE EXCEPTION 'test failure'; END $$");
    ADMIN_JDBC.execute(
        "CREATE TRIGGER test_fail_outbox_insert BEFORE INSERT ON issuer.integration_outboxes"
            + " FOR EACH ROW EXECUTE FUNCTION issuer.test_fail_outbox_insert()");
    try {
      return action.call();
    } finally {
      ADMIN_JDBC.execute("DROP TRIGGER test_fail_outbox_insert ON issuer.integration_outboxes");
      ADMIN_JDBC.execute("DROP FUNCTION issuer.test_fail_outbox_insert()");
    }
  }

  // 연결 초기화의 lock_timeout(5초)보다 먼저 끝나도록 3초까지만 기다린다.
  protected static boolean awaitLockWaiters(int expected) throws InterruptedException {
    long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(3);
    while (System.nanoTime() < deadline) {
      Integer waiting =
          ADMIN_JDBC.queryForObject(
              "SELECT count(*) FROM pg_stat_activity WHERE wait_event_type = 'Lock'",
              Integer.class);
      if (waiting != null && waiting >= expected) {
        return true;
      }
      Thread.sleep(50);
    }
    return false;
  }

  // 대기 세션 수만 세면 다른 테스트 연결의 대기와 구분되지 않아, 어느 세션이 누구에게 막혔는지 특정한다.
  protected static boolean awaitBlockedBy(int waiterPid, int blockerPid)
      throws InterruptedException {
    long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(3);
    while (System.nanoTime() < deadline) {
      Boolean blocked =
          ADMIN_JDBC.queryForObject(
              "SELECT ? = ANY(pg_blocking_pids(?))", Boolean.class, blockerPid, waiterPid);
      if (Boolean.TRUE.equals(blocked)) {
        return true;
      }
      Thread.sleep(50);
    }
    return false;
  }
}
