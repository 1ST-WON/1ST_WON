package com.woncoin.issuer.global.support;

import com.woncoin.common.support.PostgresIntegrationSupport;
import com.woncoin.issuer.global.security.TestTokens;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@SpringBootTest(properties = "jwt.secret=" + TestTokens.SECRET)
@AutoConfigureMockMvc
public abstract class IntegrationTestSupport extends PostgresIntegrationSupport {

  @DynamicPropertySource
  static void datasource(DynamicPropertyRegistry registry) {
    registry.add("spring.datasource.url", () -> jdbcUrl() + "?currentSchema=issuer");
    registry.add("spring.datasource.username", () -> ISSUER_USER);
    registry.add("spring.datasource.password", () -> ISSUER_PASSWORD);
    registry.add(
        "spring.datasource.hikari.connection-init-sql",
        () -> "SET lock_timeout = '5s'; SET statement_timeout = '5s'");
  }

  // issuer_user에는 DELETE 권한이 없어서 정리는 컨테이너 관리자 계정으로 한다.
  @BeforeEach
  void truncateTables() {
    ADMIN_JDBC.execute(
        "TRUNCATE issuer.users, issuer.companies, issuer.idempotency_records RESTART IDENTITY CASCADE");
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
