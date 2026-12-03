package com.woncoin.broker.issuerreport.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.broker.issuerreport.dto.IssuerReports.EventType;
import java.nio.file.Files;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

@Transactional
@org.springframework.test.context.TestPropertySource(
    properties = {
      "ISSUER_BROKER_SERVICE_TOKEN=" + IssuerReportRepositoryIntegrationTest.ISSUER_TOKEN,
      "MTS_BROKER_SERVICE_TOKEN=" + IssuerReportRepositoryIntegrationTest.MTS_TOKEN
    })
class IssuerReportRepositoryIntegrationTest extends IntegrationTestSupport {
  private static final UUID OFFERING = UUID.fromString("92000000-0000-4000-8000-000000000009");
  private static final UUID SECURITY = UUID.fromString("92000000-0000-4000-8000-000000000010");
  private static final UUID ACCOUNT = UUID.fromString("92000000-0000-4000-8000-000000000006");
  private static final UUID PROJECT = UUID.fromString("92000000-0000-4000-8000-000000000002");
  private static final String HASH = "0x" + "a".repeat(64);
  @Autowired IssuerReportRepository reports;
  static final String ISSUER_TOKEN = "issuer-fixture-auth-126-000000000000";
  static final String MTS_TOKEN = "mts-fixture-auth-126-000000000000000";
  @Autowired JdbcTemplate jdbc;
  @Autowired org.springframework.test.web.servlet.MockMvc mvc;

  @Test
  void 모집_미달과_발행_대기_지급_대기를_구분한다() throws Exception {
    // given
    seed();
    jdbc.update("UPDATE broker.offerings SET status='CANCELLED' WHERE id=?", OFFERING);
    jdbc.update(
        "INSERT INTO broker.allocation_runs(offering_id,valid_total,status) VALUES (?,9999,'FAILED')",
        OFFERING);
    // when
    var allocation = reports.allocation(OFFERING);
    // then
    assertThat(reports.offeringProject(OFFERING)).contains(PROJECT);
    assertThat(reports.securityProject(SECURITY)).contains(PROJECT);
    assertThat(allocation.failureReason()).isEqualTo("SUBSCRIPTION_SHORTFALL");
    assertThat(reports.issuance(SECURITY).issuanceStatus()).isEqualTo("PENDING");
    assertThat(reports.funding(SECURITY).paidAmount()).isEqualTo("0");
  }

  @Test
  void 기준일과_종료_후의_확정_권리와_이력을_조회한다() throws Exception {
    // given
    seed();
    UUID before = snapshot("b", 10, 10000, "2 hours");
    UUID after = snapshot("c", 11, 0, "1 hour");
    jdbc.update("INSERT INTO broker.snapshot_balances VALUES (?,?,10000,10000,0)", before, ACCOUNT);
    jdbc.update(
        "UPDATE broker.securities SET lifecycle_status='EXTINGUISHED',trading_status='CLOSED' WHERE id=?",
        SECURITY);
    UUID closeout =
        id(
            """
            INSERT INTO broker.closeouts(security_id,snapshot_id,status,ledger_status,completed_at)
            VALUES (?,?,'COMPLETED','APPLIED',now()-interval '1 hour') RETURNING id
            """,
            SECURITY,
            before);
    UUID issued = operation("ISSUANCE", UUID.randomUUID(), "d");
    UUID burned = operation("REDEMPTION", closeout, "e");
    ledger(issued, "ISSUE", 10000, "2 hours");
    ledger(burned, "BURN", -10000, "1 hour");
    Instant base = jdbc.queryForObject("SELECT now()", java.time.OffsetDateTime.class).toInstant();
    // when
    var rights = reports.rights(SECURITY, base.minusSeconds(5400));
    var recent = reports.rights(SECURITY, base);
    var events = reports.events(SECURITY, null, null, null, 0, 1);
    // then
    assertThat(after).isNotEqualTo(before);
    assertThat(rights.outstandingQuantity()).isEqualTo("10000");
    assertThat(rights.holderCount()).isEqualTo(1);
    assertThat(recent.outstandingQuantity()).isEqualTo("0");
    assertThat(reports.closeout(SECURITY).extinguishedQuantity()).isEqualTo("10000");
    assertThat(events.totalCount()).isEqualTo(2);
    assertThat(events.items())
        .singleElement()
        .satisfies(event -> assertThat(event.eventType()).isEqualTo(EventType.BURN));
    assertThat(
            reports
                .events(SECURITY, null, base.minusSeconds(5400), EventType.ISSUE, 0, 20)
                .totalCount())
        .isEqualTo(1);
  }

  @Test
  void 체결_수량과_온체인_확정_이전_수량을_구분한다() throws Exception {
    // given
    seed();
    UUID buy = order("BUY"), sell = order("SELL");
    UUID first = execution(buy, sell, "first", 3);
    execution(buy, sell, "second", 5);
    UUID op = operation("EXECUTION", first, "f");
    UUID step =
        id(
            "INSERT INTO broker.chain_operation_steps(operation_id,step_type,sequence) VALUES (?,'TRANSFER',1) RETURNING id",
            op);
    jdbc.update(
        """
        INSERT INTO broker.chain_attempts(operation_id,step_id,chain_id,signer_address,nonce,tx_hash,submission_status,signed_at,receipt_status)
        VALUES (?,?,11155111,?,1,?,'FINALIZED',now(),1)
        """,
        op,
        step,
        "0x" + "1".repeat(40),
        HASH);
    // when
    var trading = reports.trading(SECURITY, null, null);
    // then
    assertThat(trading.tradeCount()).isEqualTo(2);
    assertThat(trading.tradedQuantity()).isEqualTo("8");
    assertThat(trading.confirmedQuantity()).isEqualTo("3");
  }

  @Test
  void Issuer_토큰과_프로젝트가_일치할_때만_집계를_반환한다() throws Exception {
    seed();
    String path = "/api/v1/internal/issuer/offerings/" + OFFERING + "/allocation-results";
    mvc.perform(get(path)).andExpect(status().isUnauthorized());
    mvc.perform(get(path).header("Authorization", "Bearer " + MTS_TOKEN))
        .andExpect(status().isUnauthorized());
    mvc.perform(get(path).header("Authorization", "Bearer " + ISSUER_TOKEN))
        .andExpect(status().isBadRequest());
    mvc.perform(
            get(path)
                .header("Authorization", "Bearer " + ISSUER_TOKEN)
                .header("X-Issuer-Project-Id", UUID.randomUUID()))
        .andExpect(status().isNotFound());
    mvc.perform(
            get(path)
                .header("Authorization", "Bearer " + ISSUER_TOKEN)
                .header("X-Issuer-Project-Id", PROJECT))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.allocatedTotal").value("0"));
    mvc.perform(
            get("/api/v1/internal/mts/subscriptions")
                .header("Authorization", "Bearer " + ISSUER_TOKEN)
                .header("X-Mts-User-Id", "126"))
        .andExpect(status().isUnauthorized());
  }

  private UUID snapshot(String digit, int number, int supply, String age) {
    return id(
        """
        INSERT INTO broker.ledger_snapshots(security_id,block_hash,block_number,ledger_version,total_supply,created_at)
        VALUES (?,?,?,?,?,now()-CAST(? AS interval)) RETURNING id
        """,
        SECURITY,
        "0x" + digit.repeat(64),
        number,
        number,
        supply,
        age);
  }

  private UUID operation(String type, UUID business, String digit) {
    return id(
        """
        INSERT INTO broker.chain_operations(security_id,operation_type,business_id,work_key,payload_hash,chain_id,status)
        VALUES (?,?,?,?,?,11155111,'COMPLETED') RETURNING id
        """,
        SECURITY,
        type,
        business,
        "0x" + digit.repeat(64),
        HASH);
  }

  private void ledger(UUID operation, String type, int quantity, String age) {
    jdbc.update(
        """
        INSERT INTO broker.rights_ledger_entries(account_id,security_id,operation_id,tx_hash,log_index,signed_quantity,entry_type,ledger_version,posted_at)
        VALUES (?,?,?,?,0,?,?,1,now()-CAST(? AS interval))
        """,
        ACCOUNT,
        SECURITY,
        operation,
        HASH,
        quantity,
        type,
        age);
  }

  private UUID order(String side) {
    return id(
        "INSERT INTO broker.trade_orders(account_id,security_id,side,quantity,limit_price) VALUES (?,?,?,10,1) RETURNING id",
        ACCOUNT,
        SECURITY,
        side);
  }

  private UUID execution(UUID buy, UUID sell, String trade, int units) {
    return id(
        """
        INSERT INTO broker.executions(trade_id,buy_order_id,sell_order_id,security_id,quantity,price,executed_at)
        VALUES (?,?,?,?,?,1,now()) RETURNING id
        """,
        trade,
        buy,
        sell,
        SECURITY,
        units);
  }

  private void seed() throws Exception {
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
  }

  private UUID id(String sql, Object... args) {
    return jdbc.queryForObject(sql, UUID.class, args);
  }
}
