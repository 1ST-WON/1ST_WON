package com.woncoin.broker.account;

import static org.assertj.core.api.Assertions.assertThat;

import com.woncoin.broker.account.repository.InvestorReadinessRepository;
import com.woncoin.broker.account.service.InvestorReadinessService;
import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.common.mts.AccountPin;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.annotation.Transactional;

@ActiveProfiles("demo")
@TestPropertySource(properties = "BROKER_DEMO_ACCOUNT_ACTIVATION_ENABLED=true")
@Transactional
class DemoAccountActivationIntegrationTest extends IntegrationTestSupport {

  private static final AccountPin PIN = new AccountPin("0123");
  @Autowired private InvestorReadinessService readiness;
  @Autowired private InvestorReadinessRepository repository;
  @Autowired private JdbcTemplate jdbc;

  @Test
  void 신규_계좌는_오초_이후에만_활성화하고_개설_재요청은_기준_시각을_바꾸지_않는다() {
    // given
    long actor = 219_001;
    var before = Instant.now();
    var opened = readiness.open(actor, "initial", PIN);
    var due = dueAt(opened.accountId());
    // when
    var replay = readiness.open(actor, "initial", PIN);
    var anotherKey = readiness.open(actor, "second", PIN);
    int early = repository.activateDueDemoAccounts(due.minusMillis(1));
    int activated = repository.activateDueDemoAccounts(due);
    // then
    assertThat(due).isBetween(before.plusSeconds(5), Instant.now().plusSeconds(5));
    assertThat(opened.status()).isEqualTo("PENDING");
    assertThat(opened.subscriptionEnabled()).isFalse();
    assertThat(opened.tradingEnabled()).isFalse();
    assertThat(replay).isEqualTo(opened);
    assertThat(anotherKey).isEqualTo(opened);
    assertThat(early).isZero();
    assertThat(activated).isEqualTo(1);
    assertThat(readiness.account(actor))
        .satisfies(account -> {
          assertThat(account.status()).isEqualTo("ACTIVE");
          assertThat(account.subscriptionEnabled()).isTrue();
          assertThat(account.tradingEnabled()).isTrue();
        });
    assertThat(investorStatus(actor)).isEqualTo("ACTIVE");
    assertThat(dueAt(opened.accountId())).isNull();
    assertThat(repository.activateDueDemoAccounts(due)).isZero();
  }

  @Test
  void 정지된_투자자와_정지되거나_폐쇄된_계좌는_자동_활성화하지_않는다() {
    // given
    UUID accountWithSuspendedInvestor = readiness.open(219_002, "a", PIN).accountId();
    UUID suspendedAccount = readiness.open(219_003, "b", PIN).accountId();
    UUID closedAccount = readiness.open(219_004, "c", PIN).accountId();
    jdbc.update("UPDATE broker.investors SET status = 'SUSPENDED' WHERE mts_user_id = ?", 219_002);
    jdbc.update(
        "UPDATE broker.securities_accounts SET status = 'SUSPENDED' WHERE id = ?",
        suspendedAccount);
    jdbc.update(
        "UPDATE broker.securities_accounts SET status = 'CLOSED' WHERE id = ?", closedAccount);
    // when
    int activated = repository.activateDueDemoAccounts(Instant.now().plusSeconds(10));
    // then
    assertThat(activated).isZero();
    assertThat(investorStatus(219_002)).isEqualTo("SUSPENDED");
    assertThat(accountStatus(accountWithSuspendedInvestor)).isEqualTo("PENDING");
    assertThat(accountStatus(suspendedAccount)).isEqualTo("SUSPENDED");
    assertThat(accountStatus(closedAccount)).isEqualTo("CLOSED");
  }

  private Instant dueAt(UUID id) {
    var due =
        jdbc.queryForObject(
            "SELECT demo_activation_due_at FROM broker.securities_accounts WHERE id = ?",
            OffsetDateTime.class,
            id);
    return due == null ? null : due.toInstant();
  }

  private String investorStatus(long actor) {
    return jdbc.queryForObject(
        "SELECT status FROM broker.investors WHERE mts_user_id = ?", String.class, actor);
  }

  private String accountStatus(UUID accountId) {
    return jdbc.queryForObject(
        "SELECT status FROM broker.securities_accounts WHERE id = ?", String.class, accountId);
  }
}
