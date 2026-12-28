package com.woncoin.broker.subscription.service;

import static org.assertj.core.api.Assertions.*;

import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.broker.subscription.dto.InvestorSubscriptions.Apply;
import com.woncoin.common.exception.BusinessException;
import java.nio.file.Files;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

@Transactional
@org.springframework.test.context.TestPropertySource(
    properties = "MTS_BROKER_SERVICE_TOKEN=mts-test-service-token-for-local-http-only")
class InvestorSubscriptionIntegrationTest extends IntegrationTestSupport {
  private static final UUID OFFERING = UUID.fromString("92000000-0000-4000-8000-000000000009");
  private static final UUID ACCOUNT = UUID.fromString("92000000-0000-4000-8000-000000000006");
  private static final UUID INVESTOR = UUID.fromString("92000000-0000-4000-8000-000000000005");
  private static final UUID SECURITY = UUID.fromString("92000000-0000-4000-8000-000000000010");
  private static final long ACTOR = 117L;
  @Autowired org.springframework.test.web.servlet.MockMvc mvc;
  @Autowired InvestorSubscriptionService subscriptions;
  @Autowired JdbcTemplate jdbc;

  @Test
  void 청약을_한_번만_예약하고_한도와_소유권을_검사한다() throws Exception {
    // given
    UUID ack = seed();
    var request = new Apply(ACCOUNT, "5", ack);
    // when
    assertThatThrownBy(() ->
            subscriptions.apply(ACTOR, "over-limit", OFFERING, new Apply(ACCOUNT, "3001", ack)))
        .isInstanceOf(BusinessException.class)
        .hasMessage("OFFER-003");
    var result = subscriptions.apply(ACTOR, "first", OFFERING, request);
    // then
    assertThat(result.requiredMargin()).isEqualTo("50000");
    assertThat(subscriptions.apply(ACTOR, "first", OFFERING, request)).isEqualTo(result);
    assertThatThrownBy(
            () -> subscriptions.apply(ACTOR, "first", OFFERING, new Apply(ACCOUNT, "1", ack)))
        .isInstanceOf(BusinessException.class)
        .hasMessage("COMMON-006");
    assertThatThrownBy(() -> subscriptions.apply(ACTOR, "next", OFFERING, request))
        .isInstanceOf(BusinessException.class)
        .hasMessage("OFFER-005");
    assertThatThrownBy(() -> subscriptions.apply(ACTOR + 1, "foreign", OFFERING, request))
        .isInstanceOf(BusinessException.class)
        .hasMessage("COMMON-003");
    assertThat(
            jdbc.queryForObject(
                "SELECT reserved_amount::text FROM broker.cash_balances WHERE account_id=?",
                String.class,
                ACCOUNT))
        .isEqualTo("50000");
    assertThat(subscriptions.list(ACTOR, OFFERING, null, 0, 10).totalCount()).isEqualTo(1);
    assertThat(subscriptions.list(ACTOR, null, null, 0, 10).items())
        .singleElement()
        .satisfies(item -> {
          assertThat(item.offeringId()).isEqualTo(OFFERING);
          assertThat(item.offeringTitle()).isEqualTo("WattON Biz 1.0");
        });
    assertThat(subscriptions.list(ACTOR + 1, OFFERING, null, 0, 10).items()).isEmpty();
    assertThat(subscriptions.find(ACTOR, result.subscriptionId()).allocatedQuantity()).isNull();
  }

  @Test
  void 완료된_본인_소각만_조회한다() throws Exception {
    // given
    seed();
    UUID closeout =
        jdbc.queryForObject(
            "INSERT INTO broker.closeouts(security_id,status) VALUES (?,'RECONCILING') RETURNING id",
            UUID.class,
            SECURITY);
    String hash = "0x" + "1".repeat(64);
    UUID operation =
        jdbc.queryForObject(
            """
            INSERT INTO broker.chain_operations(security_id,operation_type,business_id,work_key,payload_hash,chain_id,status)
            VALUES (?,'REDEMPTION',?,?,?,11155111,'RECONCILING') RETURNING id
            """,
            UUID.class,
            SECURITY,
            closeout,
            hash,
            hash);
    jdbc.update(
        """
        INSERT INTO broker.rights_ledger_entries(account_id,security_id,operation_id,tx_hash,log_index,signed_quantity,ledger_version,entry_type)
        VALUES (?,?,?,?,0,-2500,1,'BURN')
        """,
        ACCOUNT,
        SECURITY,
        operation,
        hash);
    // when
    assertThat(subscriptions.extinguishments(ACTOR, null, 0, 10).items()).isEmpty();
    UUID snapshot =
        jdbc.queryForObject(
            """
            INSERT INTO broker.ledger_snapshots(security_id,block_hash,block_number,ledger_version,total_supply,cumulative_burned)
            VALUES (?,?,123,1,0,2500) RETURNING id
            """,
            UUID.class,
            SECURITY,
            hash);
    jdbc.update(
        "UPDATE broker.closeouts SET snapshot_id=?,ledger_status='APPLIED',status='COMPLETED',completed_at=now() WHERE id=?",
        snapshot,
        closeout);
    jdbc.update(
        "UPDATE broker.chain_operations SET status='COMPLETED',completed_at=now() WHERE id=?",
        operation);
    // then
    assertThat(subscriptions.extinguishments(ACTOR, SECURITY, 0, 10).items())
        .singleElement()
        .satisfies(item -> assertThat(item.extinguishedQuantity()).isEqualTo("2500"));
    assertThat(subscriptions.extinguishments(ACTOR + 1, SECURITY, 0, 10).items()).isEmpty();
  }

  @Test
  void 내부_경로는_MTS_전용_인증으로만_접근한다() throws Exception {
    // given
    var request =
        org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(
                "/api/v1/internal/mts/subscriptions")
            .header("X-Mts-User-Id", ACTOR);
    // when
    var missing = mvc.perform(request);
    var invalid = mvc.perform(request.header("Authorization", "Bearer invalid"));
    var valid =
        mvc.perform(
            org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(
                    "/api/v1/internal/mts/subscriptions")
                .header("X-Mts-User-Id", ACTOR)
                .header("Authorization", "Bearer mts-test-service-token-for-local-http-only"));
    // then
    missing.andExpect(
        org.springframework.test.web.servlet.result.MockMvcResultMatchers.status()
            .isUnauthorized());
    invalid.andExpect(
        org.springframework.test.web.servlet.result.MockMvcResultMatchers.status()
            .isUnauthorized());
    valid.andExpect(
        org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
  }

  private UUID seed() throws Exception {
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    jdbc.update(
        "UPDATE broker.investors SET status='ACTIVE',mts_user_id=? WHERE id=?", ACTOR, INVESTOR);
    jdbc.update(
        "UPDATE broker.securities_accounts SET status='ACTIVE',subscription_enabled=true WHERE id=?",
        ACCOUNT);
    jdbc.update(
        """
        UPDATE broker.offerings SET status='OPEN',published_at=now()-interval '2 hours',
          opens_at=now()-interval '1 hour',closes_at=now()+interval '1 hour' WHERE id=?
        """,
        OFFERING);
    jdbc.update(
        "INSERT INTO broker.cash_balances(account_id,confirmed_amount) VALUES (?,30000000)",
        ACCOUNT);
    return jdbc.queryForObject(
        """
        INSERT INTO broker.disclosure_acks(account_id,offering_id,disclosure_version) VALUES (?,?,0) RETURNING id
        """,
        UUID.class,
        ACCOUNT,
        OFFERING);
  }
}
