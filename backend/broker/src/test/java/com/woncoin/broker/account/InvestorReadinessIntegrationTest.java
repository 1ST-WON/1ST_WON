package com.woncoin.broker.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.account.service.AccountPinService;
import com.woncoin.broker.account.service.InvestorReadinessService;
import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.mts.AccountPin;
import com.woncoin.common.mts.InvestorReadiness.DisclosureRequest;
import com.woncoin.common.mts.InvestorReadiness.OrderValidationRequest;
import java.nio.file.Files;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Transactional
@TestPropertySource(
    properties = "MTS_BROKER_SERVICE_TOKEN=mts-test-service-token-for-local-http-only")
class InvestorReadinessIntegrationTest extends IntegrationTestSupport {

  private static final long ACTOR = 117L;
  private static final UUID INSTITUTION = UUID.fromString("92000000-0000-4000-8000-000000000004");
  private static final UUID ACCOUNT = UUID.fromString("92000000-0000-4000-8000-000000000006");
  private static final UUID INVESTOR = UUID.fromString("92000000-0000-4000-8000-000000000005");
  private static final UUID OFFERING = UUID.fromString("92000000-0000-4000-8000-000000000009");
  private static final UUID SECURITY = UUID.fromString("92000000-0000-4000-8000-000000000010");

  @Autowired private InvestorReadinessService readiness;
  @Autowired private AccountPinService pins;
  @Autowired private JdbcTemplate jdbc;
  @Autowired private MockMvc mvc;

  @Test
  void 모의_계좌를_개설하면_본인만_조회하고_재요청의_계좌가_같다() throws Exception {
    // given
    long actor = 110_027L;
    // when
    var initial = readiness.open(actor, "open-account", new AccountPin("0123"));
    var replay = readiness.open(actor, "open-account", new AccountPin("0123"));
    var anotherKey = readiness.open(actor, "open-account-again", new AccountPin("0123"));
    // then
    assertThat(initial.status()).isEqualTo("PENDING");
    assertThat(initial.subscriptionEnabled()).isFalse();
    assertThat(initial.tradingEnabled()).isFalse();
    assertThat(
            jdbc.queryForObject(
                "SELECT demo_activation_due_at IS NULL FROM broker.securities_accounts WHERE id = ?",
                Boolean.class,
                initial.accountId()))
        .isTrue();
    assertThat(initial.pinRegistered()).isTrue();
    assertThatThrownBy(() -> readiness.open(actor, "open-account", new AccountPin("4321")))
        .isInstanceOf(BusinessException.class)
        .hasMessage("COMMON-006");
    assertThat(replay).isEqualTo(initial);
    assertThat(anotherKey).isEqualTo(initial);
    assertThat(readiness.account(actor)).isEqualTo(initial);
    assertThatThrownBy(() -> readiness.account(actor + 1))
        .isInstanceOf(BusinessException.class)
        .hasMessage("COMMON-004");
    assertThat(
            jdbc.queryForObject(
                "SELECT confirmed_amount::text FROM broker.cash_balances WHERE account_id = ?",
                String.class,
                initial.accountId()))
        .isEqualTo("0");
  }

  @Test
  void 기존_계좌는_한_번만_PIN을_설정하고_다른_투자자에게_노출하지_않는다() throws Exception {
    // given
    seed();
    var pin = new AccountPin("0123");
    // when
    assertThat(readiness.account(ACTOR).pinRegistered()).isFalse();
    pins.register(ACTOR, ACCOUNT, "first-pin", pin);
    pins.register(ACTOR, ACCOUNT, "first-pin", pin);
    // then
    assertThat(readiness.account(ACTOR).pinRegistered()).isTrue();
    assertThatThrownBy(() -> pins.register(ACTOR, ACCOUNT, "second-pin", new AccountPin("4321")))
        .isInstanceOf(BusinessException.class)
        .hasMessage("PIN-002");
    assertThatThrownBy(() -> pins.register(ACTOR + 1, ACCOUNT, "foreign-pin", pin))
        .isInstanceOf(BusinessException.class)
        .hasMessage("COMMON-004");
    assertThat(
            jdbc.queryForObject(
                "SELECT pin_hash FROM broker.account_pins WHERE account_id = ?",
                String.class,
                ACCOUNT))
        .isNotEqualTo(pin.accountPin());
  }

  @Test
  @Transactional(propagation = Propagation.NOT_SUPPORTED)
  void 비밀번호_연속_실패는_유지되고_잠금_만료_후_올바른_입력으로_초기화된다() {
    // given
    long actor = 130_027L;
    var pin = new AccountPin("0123");
    var wrong = new AccountPin("4321");
    var account = readiness.open(actor, "lock-open", pin).accountId();
    try {
      // when
      for (int count = 1; count < 5; count++) {
        assertThatThrownBy(() -> pins.verify(actor, account, wrong))
            .isInstanceOf(BusinessException.class)
            .hasMessage("PIN-003");
      }
      assertThatThrownBy(() -> pins.verify(actor, account, wrong))
          .isInstanceOf(BusinessException.class)
          .hasMessage("PIN-004");
      // then
      assertThatThrownBy(() -> pins.verify(actor, account, pin))
          .isInstanceOf(BusinessException.class)
          .hasMessage("PIN-004");
      assertThatThrownBy(() -> pins.verify(actor + 1, account, pin))
          .isInstanceOf(BusinessException.class)
          .hasMessage("COMMON-004");
      ADMIN_JDBC.update(
          "UPDATE broker.account_pins SET locked_until = now() - interval '1 second' WHERE account_id = ?",
          account);
      pins.verify(actor, account, pin);
      assertThat(
              jdbc.queryForObject(
                  "SELECT failed_attempts FROM broker.account_pins WHERE account_id = ?",
                  Integer.class,
                  account))
          .isZero();
    } finally {
      ADMIN_JDBC.update("DELETE FROM broker.cash_balances WHERE account_id = ?", account);
      ADMIN_JDBC.update("DELETE FROM broker.securities_accounts WHERE id = ?", account);
      ADMIN_JDBC.update("DELETE FROM broker.investors WHERE mts_user_id = ?", actor);
      ADMIN_JDBC.update(
          "DELETE FROM broker.idempotency_records WHERE actor_id = ?", "mts:" + actor);
    }
  }

  @Test
  @Transactional(propagation = Propagation.NOT_SUPPORTED)
  void 같은_투자자가_동시에_요청해도_계좌는_한_개만_개설된다() throws Exception {
    // given
    long actor = 120_027L;
    var barrier = new CyclicBarrier(2);
    boolean institutionExists =
        jdbc.queryForObject(
            "SELECT EXISTS (SELECT 1 FROM broker.institutions WHERE id = ?)",
            Boolean.class,
            INSTITUTION);
    try (var executor = Executors.newFixedThreadPool(2)) {
      // when
      var first =
          executor.submit(() -> {
            barrier.await(5, TimeUnit.SECONDS);
            return readiness.open(actor, "concurrent-first", new AccountPin("0123"));
          });
      var second =
          executor.submit(() -> {
            barrier.await(5, TimeUnit.SECONDS);
            return readiness.open(actor, "concurrent-second", new AccountPin("0123"));
          });
      // then
      assertThat(second.get(10, TimeUnit.SECONDS).accountId())
          .isEqualTo(first.get(10, TimeUnit.SECONDS).accountId());
      assertThat(
              jdbc.queryForObject(
                  "SELECT count(*) FROM broker.securities_accounts a JOIN broker.investors i ON i.id = a.investor_id WHERE i.mts_user_id = ?",
                  Long.class,
                  actor))
          .isEqualTo(1);
    } finally {
      ADMIN_JDBC.update(
          """
          DELETE FROM broker.cash_balances WHERE account_id IN (
            SELECT a.id FROM broker.securities_accounts a JOIN broker.investors i ON i.id = a.investor_id WHERE i.mts_user_id = ?
          )
          """,
          actor);
      ADMIN_JDBC.update(
          "DELETE FROM broker.securities_accounts WHERE investor_id IN (SELECT id FROM broker.investors WHERE mts_user_id = ?)",
          actor);
      ADMIN_JDBC.update("DELETE FROM broker.investors WHERE mts_user_id = ?", actor);
      ADMIN_JDBC.update(
          "DELETE FROM broker.idempotency_records WHERE actor_id = ?", "mts:" + actor);
      if (!institutionExists) {
        ADMIN_JDBC.update(
            """
            DELETE FROM broker.institutions WHERE id = ?
              AND NOT EXISTS (SELECT 1 FROM broker.securities_accounts WHERE institution_id = ?)
            """,
            INSTITUTION,
            INSTITUTION);
      }
    }
  }

  @Test
  void 최신_설명서를_한_번만_기록하고_이전_버전과_타인_계좌를_거절한다() throws Exception {
    // given
    seed();
    var current = new DisclosureRequest(ACCOUNT, 1);
    // when
    var acknowledgment = readiness.acknowledge(ACTOR, "ack", OFFERING, current);
    var replay = readiness.acknowledge(ACTOR, "ack", OFFERING, current);
    // then
    assertThat(acknowledgment.eligible()).isTrue();
    assertThat(replay).isEqualTo(acknowledgment);
    assertThatThrownBy(
            () -> readiness.acknowledge(ACTOR, "ack", OFFERING, new DisclosureRequest(ACCOUNT, 0)))
        .isInstanceOf(BusinessException.class)
        .hasMessage("COMMON-006");
    assertThatThrownBy(
            () -> readiness.acknowledge(ACTOR, "old", OFFERING, new DisclosureRequest(ACCOUNT, 0)))
        .isInstanceOf(BusinessException.class)
        .hasMessage("OFFER-004");
    assertThatThrownBy(() -> readiness.acknowledge(ACTOR + 1, "foreign", OFFERING, current))
        .isInstanceOf(BusinessException.class)
        .hasMessage("COMMON-003");
    assertThat(
            jdbc.queryForList(
                "SELECT id FROM broker.disclosure_acks WHERE account_id = ?", UUID.class, ACCOUNT))
        .containsExactly(acknowledgment.acknowledgmentId());
  }

  @Test
  void 매수와_매도_사전_검증은_가용_잔고를_확인하고_예약량을_바꾸지_않는다() throws Exception {
    // given
    seed();
    // when
    var buy =
        readiness.validateOrder(
            ACTOR, new OrderValidationRequest(ACCOUNT, SECURITY, "BUY", "3", "1200"));
    var sell =
        readiness.validateOrder(
            ACTOR, new OrderValidationRequest(ACCOUNT, SECURITY, "SELL", "4", "1200"));
    var shortBuy =
        readiness.validateOrder(
            ACTOR, new OrderValidationRequest(ACCOUNT, SECURITY, "BUY", "4", "1200"));
    // then
    assertThat(buy.eligible()).isTrue();
    assertThat(buy.estimatedFee()).isEqualTo("7");
    assertThat(buy.requiredCash()).isEqualTo("3607");
    assertThat(sell.availableQuantity()).isEqualTo("3");
    assertThat(sell.reasonCodes()).containsExactly("TRADE-002");
    assertThat(shortBuy.reasonCodes()).containsExactly("TRADE-003");
    assertThat(
            jdbc.queryForObject(
                "SELECT reserved_amount::text FROM broker.cash_balances WHERE account_id = ?",
                String.class,
                ACCOUNT))
        .isEqualTo("1000");
    assertThat(
            jdbc.queryForObject(
                "SELECT reserved_quantity::text FROM broker.positions WHERE account_id = ?",
                String.class,
                ACCOUNT))
        .isEqualTo("2");
  }

  @Test
  void 계좌_개설도_MTS_서비스_인증이_필요하다() throws Exception {
    // given
    String path = "/api/v1/internal/mts/accounts";
    // when
    var missing =
        mvc.perform(post(path).header("X-Mts-User-Id", ACTOR).header("Idempotency-Key", "open"));
    var valid =
        mvc.perform(
            post(path)
                .header("X-Mts-User-Id", ACTOR)
                .header("Idempotency-Key", "open")
                .header("Authorization", "Bearer mts-test-service-token-for-local-http-only")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"accountPin\":\"0123\"}"));
    // then
    missing.andExpect(status().isUnauthorized());
    valid.andExpect(status().isAccepted()).andExpect(jsonPath("$.tradingEnabled").value(false));
  }

  private void seed() throws Exception {
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    jdbc.update(
        "UPDATE broker.investors SET status = 'ACTIVE', mts_user_id = ? WHERE id = ?",
        ACTOR,
        INVESTOR);
    jdbc.update(
        "UPDATE broker.securities_accounts SET status = 'ACTIVE', subscription_enabled = true, trading_enabled = true WHERE id = ?",
        ACCOUNT);
    jdbc.update(
        """
        UPDATE broker.offerings SET status = 'OPEN', disclosure_version = 1,
          published_at = now() - interval '2 hours', opens_at = now() - interval '1 hour',
          closes_at = now() + interval '1 hour'
        WHERE id = ?
        """,
        OFFERING);
    jdbc.update(
        "UPDATE broker.securities SET lifecycle_status = 'ISSUED', trading_status = 'OPEN' WHERE id = ?",
        SECURITY);
    jdbc.update(
        "INSERT INTO broker.cash_balances(account_id, confirmed_amount, reserved_amount) VALUES (?, 5000, 1000)",
        ACCOUNT);
    jdbc.update(
        """
        INSERT INTO broker.positions(account_id, security_id, confirmed_quantity, reserved_quantity)
        VALUES (?, ?, 5, 2)
        """,
        ACCOUNT,
        SECURITY);
  }
}
