package com.woncoin.broker.offering.service;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.broker.offering.dto.SettlementDtos.*;
import com.woncoin.broker.offering.repository.OfferingDocumentRepository;
import com.woncoin.broker.subscription.service.InvestorSubscriptionService;
import com.woncoin.common.exception.BusinessException;
import java.nio.file.Files;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@Transactional
class OfferingSettlementIntegrationTest extends IntegrationTestSupport {
  private static final UUID OFFER = UUID.fromString("92000000-0000-4000-8000-000000000009");
  private static final UUID SECURITY = UUID.fromString("92000000-0000-4000-8000-000000000010");
  @Autowired OfferingSettlementService service;
  @Autowired SettlementProgressService progress;
  @Autowired OfferingDocumentRepository offerings;
  @Autowired InvestorSubscriptionService investor;
  @Autowired JdbcTemplate jdbc;
  @Autowired MockMvc mvc;

  @Test
  void 공모를_다시_조회하면_등록_발행_지급_ID가_유지된다() throws Exception {
    // given
    var actor = seed();
    order(101, 10000, 100000000);
    var openView = offerings.view(OFFER).orElseThrow();
    var available = progress.describe(openView, progress.rows(List.of(openView)).get(OFFER), true);
    var run = service.allocate(actor, "allocate-progress", OFFER, new Allocate(0L));
    var payment = service.settle(actor, "pay-progress", OFFER, new Settle(run.allocationRunId()));
    var registration =
        service.register(actor, "register-progress", OFFER, new Register(payment.settlementId()));
    service.decide(
        actor,
        "approve-progress",
        registration.registrationId(),
        new Decide(Decision.APPROVED, "test-reference", "10000"));
    var issuance =
        id(
            """
            INSERT INTO broker.initial_issuances
              (security_id, registration_id, allocation_run_id, approved_total, status, ledger_status, reconciled_at)
            VALUES (?,?,?,10000,'COMPLETED','APPLIED',now()) RETURNING id
            """,
            SECURITY,
            registration.registrationId(),
            run.allocationRunId());
    var payout = service.funding(actor, "funding-progress", SECURITY, new Funding(issuance));

    // when
    var view = offerings.view(OFFER).orElseThrow();
    var row = progress.rows(List.of(view)).get(OFFER);
    var detail = progress.describe(view, row, true);
    var listing = progress.describe(view, row, false);

    // then
    assertThat(available.links()).containsOnlyKeys("allocate");
    assertThat(detail.subscriptionCount()).isEqualTo("1");
    assertThat(detail.allocation()).isEqualTo(run);
    assertThat(detail.payment()).isEqualTo(payment);
    assertThat(detail.registration().registrationId()).isEqualTo(registration.registrationId());
    assertThat(detail.issuance().issuanceId()).isEqualTo(issuance);
    assertThat(detail.payout().fundingPayoutId()).isEqualTo(payout.fundingPayoutId());
    assertThat(listing.links()).isEmpty();
    assertThat(detail.links()).isEmpty();
  }

  @Test
  void 초과청약에서_균등배정하고_납입과_환불을_한_번만_반영한다() throws Exception {
    // given
    var actor = seed();
    order(101, 3000, 30000000);
    order(102, 3000, 30000000);
    order(103, 3000, 30000000);
    UUID subscription = order(104, 3000, 30000000);
    // when
    var allocation = service.allocate(actor, "allocate", OFFER, new Allocate(0L));
    var request = new Settle(allocation.allocationRunId());
    var paid = service.settle(actor, "pay", OFFER, request);
    var registration =
        service.register(actor, "register", OFFER, new Register(paid.settlementId()));
    var approved =
        service.decide(
            actor,
            "decide",
            registration.registrationId(),
            new Decide(Decision.APPROVED, "approval-ref", "10000"));
    // then
    assertThat(allocation.validQuantity()).isEqualTo("12000");
    assertThat(paid.validPaidQuantity()).isEqualTo("10000");
    assertThat(paid.refundedAmount()).isEqualTo("20000000");
    assertThat(service.settle(actor, "pay", OFFER, request)).isEqualTo(paid);
    assertThat(service.settle(actor, "pay-again", OFFER, request)).isEqualTo(paid);
    assertThat(approved.approvedQuantity()).isEqualTo("10000");
    assertThat(investor.find(104, subscription).allocatedQuantity()).isEqualTo("2500");
    assertThat(investor.find(104, subscription).refundAmount()).isEqualTo("5000000");
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.cash_ledger_entries WHERE source_type='SUBSCRIPTION_PAYMENT'",
                Long.class))
        .isEqualTo(4L);
    assertThat(
            jdbc.queryForList(
                """
                SELECT reserved_amount::text FROM broker.cash_balances
                WHERE account_id IN (SELECT account_id FROM broker.subscriptions WHERE offering_id = ?)
                """,
                String.class,
                OFFER))
        .containsExactly("0", "0", "0", "0");
  }

  @Test
  void 모집이_미달되면_전액예약을_해제하고_등록을_차단한다() throws Exception {
    // given
    var actor = seed();
    UUID id = order(101, 9999, 99990000);
    // when
    var allocation = service.allocate(actor, "short", OFFER, new Allocate(0L));
    var payment = service.payment(actor, OFFER);
    // then
    assertThat(allocation.status()).isEqualTo("FAILED");
    assertThat(payment.validPaidQuantity()).isEqualTo("0");
    assertThat(payment.refundedAmount()).isEqualTo("99990000");
    assertThat(investor.find(101, id).refundAmount()).isEqualTo("99990000");
    assertThatThrownBy(
            () -> service.register(actor, "register", OFFER, new Register(payment.settlementId())))
        .isInstanceOf(BusinessException.class);
  }

  @Test
  void 최종_유효_납입이_미달되면_누구의_현금도_차감하지_않는다() throws Exception {
    // given
    var actor = seed();
    order(101, 9999, 99990000);
    order(102, 1, 9999);
    // when
    var allocation = service.allocate(actor, "allocate", OFFER, new Allocate(0L));
    var payment = service.settle(actor, "pay", OFFER, new Settle(allocation.allocationRunId()));
    // then
    assertThat(payment.status()).isEqualTo("FAILED");
    assertThat(payment.validPaidQuantity()).isEqualTo("0");
    assertThat(payment.refundedAmount()).isEqualTo("99999999");
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.cash_ledger_entries WHERE source_type='SUBSCRIPTION_PAYMENT'",
                Long.class))
        .isZero();
  }

  @Test
  void 발행과_대사가_확정된_뒤에만_조달금_한_건을_기록한다() throws Exception {
    // given
    var actor = seed();
    order(101, 10000, 100000000);
    var run = service.allocate(actor, "allocation", OFFER, new Allocate(0L));
    var paid = service.settle(actor, "pay", OFFER, new Settle(run.allocationRunId()));
    var reg = service.register(actor, "register", OFFER, new Register(paid.settlementId()));
    assertThatThrownBy(() ->
            service.decide(
                actor, "bad", reg.registrationId(), new Decide(Decision.APPROVED, "wrong", "9999")))
        .isInstanceOf(BusinessException.class)
        .hasMessage("ISSUE-002");
    service.decide(
        actor, "ok", reg.registrationId(), new Decide(Decision.APPROVED, "correct", "10000"));
    UUID issuance =
        id(
            """
            INSERT INTO broker.initial_issuances(security_id,registration_id,allocation_run_id,approved_total)
            VALUES (?,?,?,10000) RETURNING id
            """,
            SECURITY,
            reg.registrationId(),
            run.allocationRunId());
    // when
    assertThatThrownBy(() -> service.funding(actor, "early", SECURITY, new Funding(issuance)))
        .isInstanceOf(BusinessException.class);
    jdbc.update(
        "UPDATE broker.initial_issuances SET status='COMPLETED',ledger_status='APPLIED',reconciled_at=now() WHERE id=?",
        issuance);
    var payout = service.funding(actor, "fund", SECURITY, new Funding(issuance));
    // then
    assertThat(payout.payableAmount()).isEqualTo("98000000");
    assertThat(service.funding(actor, "retry", SECURITY, new Funding(issuance))).isEqualTo(payout);
    assertThat(service.fundingResult(actor, SECURITY, payout.fundingPayoutId())).isEqualTo(payout);
    assertThat(
            jdbc.queryForObject(
                "SELECT fee_amount::text FROM broker.funding_payouts WHERE id=?",
                String.class,
                payout.fundingPayoutId()))
        .isEqualTo("2000000");
  }

  @Test
  void 기준_시각_스냅샷을_고정하고_0원은_지급대상에서_제외한다() throws Exception {
    // given
    var actor = seed();
    jdbc.update("UPDATE broker.securities SET lifecycle_status='ISSUED' WHERE id=?", SECURITY);
    UUID account = id("SELECT id FROM broker.securities_accounts LIMIT 1");
    UUID report = report();
    UUID historical = snapshot("a", 100, 10000, true);
    UUID newer = snapshot("b", 101, 10000, false);
    jdbc.update(
        "INSERT INTO broker.snapshot_balances VALUES (?,?,10000,10000,0)", historical, account);
    jdbc.update("INSERT INTO broker.snapshot_balances VALUES (?,?,10000,10000,0)", newer, account);
    Instant record =
        jdbc.queryForObject("SELECT now()", java.time.OffsetDateTime.class).toInstant();
    var request = new Distribute(report, record, "Asia/Seoul", "1");
    // when
    var rounded = service.distribution(actor, "round", SECURITY, request);
    // then
    assertThat(rounded.snapshotId()).isEqualTo(historical);
    assertThat(rounded.status()).isEqualTo("COMPLETED");
    assertThat(rounded.issuerAmount()).isEqualTo("1");
    assertThat(service.distribution(actor, "round", SECURITY, request)).isEqualTo(rounded);
    assertThat(
            jdbc.queryForObject(
                "SELECT status FROM broker.distribution_lines WHERE round_id=?",
                String.class,
                rounded.roundId()))
        .isEqualTo("ZERO_AMOUNT");
  }

  @Test
  void 권리자_좌수가_없을_때_회차를_보류하고_비인증_호출을_거부한다() throws Exception {
    // given
    String actor = seed();
    jdbc.update("UPDATE broker.securities SET lifecycle_status='ISSUED' WHERE id=?", SECURITY);
    UUID report = report();
    snapshot("c", 100, 0, true);
    Instant at = jdbc.queryForObject("SELECT now()", java.time.OffsetDateTime.class).toInstant();
    // when
    var round =
        service.distribution(
            actor, "empty", SECURITY, new Distribute(report, at, "Asia/Seoul", "10000"));
    // then
    assertThat(round.status()).isEqualTo("ON_HOLD");
    mvc.perform(get("/api/v1/offerings/{id}/allocation-runs", OFFER))
        .andExpect(status().isUnauthorized());
  }

  @Test
  @Transactional(propagation = org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
  void 동시_배정_재요청은_한_번만_공모를_정산한다() throws Exception {
    // given
    String actor =
        jdbc.queryForObject(
            "INSERT INTO broker.users(login_id,role,status) VALUES ('parallel-settlement','STAFF','ACTIVE') RETURNING id::text",
            String.class);
    UUID review =
        id(
            "INSERT INTO broker.project_reviews(external_project_id) VALUES (?) RETURNING id",
            UUID.randomUUID());
    UUID application =
        id(
            "INSERT INTO broker.issuance_applications(review_id,desired_quantity,desired_unit_price) VALUES (?,10000,10000) RETURNING id",
            review);
    UUID offering =
        id(
            """
            INSERT INTO broker.offerings(application_id,target_quantity,unit_price,subscription_limit,
              margin_rate_bps,opens_at,closes_at,published_at,status,title,disclosure_version)
            VALUES (?,10000,10000,3000,10000,now()-interval '2 hours',now()-interval '1 hour',
              now()-interval '3 hours','OPEN','Parallel test',0) RETURNING id
            """,
            application);
    var barrier = new java.util.concurrent.CyclicBarrier(2);
    java.util.concurrent.Callable<Allocation> operation =
        () -> {
          barrier.await(5, java.util.concurrent.TimeUnit.SECONDS);
          return service.allocate(actor, "parallel-allocate", offering, new Allocate(0L));
        };
    // when
    try (var pool = java.util.concurrent.Executors.newFixedThreadPool(2)) {
      var first = pool.submit(operation);
      var second = pool.submit(operation);
      var result = first.get(10, java.util.concurrent.TimeUnit.SECONDS);
      // then
      assertThat(second.get(10, java.util.concurrent.TimeUnit.SECONDS)).isEqualTo(result);
      assertThat(
              jdbc.queryForObject(
                  "SELECT count(*) FROM broker.allocation_runs WHERE offering_id=?",
                  Long.class,
                  offering))
          .isEqualTo(1);
      assertThat(
              jdbc.queryForObject(
                  "SELECT count(*) FROM broker.payment_reconciliation_runs WHERE allocation_run_id=?",
                  Long.class,
                  result.allocationRunId()))
          .isEqualTo(1);
    } finally {
      ADMIN_JDBC.update(
          "DELETE FROM broker.idempotency_records WHERE actor_id=? AND route=?",
          actor,
          "/offerings/" + offering + "/allocation-runs");
      ADMIN_JDBC.update(
          "DELETE FROM broker.payment_reconciliation_runs WHERE allocation_run_id IN (SELECT id FROM broker.allocation_runs WHERE offering_id=?)",
          offering);
      ADMIN_JDBC.update("DELETE FROM broker.allocation_runs WHERE offering_id=?", offering);
      ADMIN_JDBC.update("DELETE FROM broker.offerings WHERE id=?", offering);
      ADMIN_JDBC.update("DELETE FROM broker.issuance_applications WHERE id=?", application);
      ADMIN_JDBC.update("DELETE FROM broker.project_reviews WHERE id=?", review);
    }
  }

  private UUID snapshot(String digit, int block, int supply, boolean historical) {
    return id(
        """
        INSERT INTO broker.ledger_snapshots(security_id,block_hash,block_number,ledger_version,total_supply,created_at)
        VALUES (?,?,?,?,?,CASE WHEN ? THEN now()-interval '1 hour' ELSE now()+interval '1 hour' END) RETURNING id
        """,
        SECURITY,
        "0x" + digit.repeat(64),
        block,
        block,
        supply,
        historical);
  }

  private UUID report() {
    return id(
        """
        INSERT INTO broker.performance_reports(external_project_id,period_start,period_end,review_status,summary,submitted_at)
        VALUES ('92000000-0000-4000-8000-000000000002',current_date,current_date,'APPROVED','demo',now()) RETURNING id
        """);
  }

  private UUID order(int mts, int quantity, long margin) {
    UUID investorId =
        id("INSERT INTO broker.investors(mts_user_id,status) VALUES(?,'ACTIVE') RETURNING id", mts);
    UUID account =
        id(
            "INSERT INTO broker.securities_accounts(investor_id,institution_id) VALUES(?,'92000000-0000-4000-8000-000000000004') RETURNING id",
            investorId);
    UUID ack =
        id(
            "INSERT INTO broker.disclosure_acks(account_id,offering_id,disclosure_version) VALUES(?,?,0) RETURNING id",
            account,
            OFFER);
    jdbc.update(
        "INSERT INTO broker.cash_balances(account_id,confirmed_amount,reserved_amount) VALUES (?,?,?)",
        account,
        margin,
        margin);
    return id(
        """
        INSERT INTO broker.subscriptions(account_id,offering_id,acknowledgment_id,quantity,required_margin,status)
        VALUES(?,?,?,?,?,'VALID') RETURNING id
        """,
        account,
        OFFER,
        ack,
        quantity,
        margin);
  }

  private String seed() throws Exception {
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    jdbc.update(
        "UPDATE broker.offerings SET status='OPEN',published_at=now()-interval '3 hours',opens_at=now()-interval '2 hours',closes_at=now()-interval '1 hour' WHERE id=?",
        OFFER);
    return jdbc.queryForObject(
        "INSERT INTO broker.users(login_id,role,status) VALUES ('settlement-test','STAFF','ACTIVE') RETURNING id::text",
        String.class);
  }

  private UUID id(String sql, Object... args) {
    return jdbc.queryForObject(sql, UUID.class, args);
  }
}
