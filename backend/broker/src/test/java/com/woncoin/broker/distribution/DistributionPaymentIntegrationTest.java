package com.woncoin.broker.distribution;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.given;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.company.dto.CompanyReviews.CompanyState;
import com.woncoin.broker.company.dto.CompanyReviews.Status;
import com.woncoin.broker.global.client.IssuerCompanyClient;
import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.common.security.JwtTokenProvider;
import java.nio.file.Files;
import java.time.Instant;
import java.time.ZoneId;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

@TestPropertySource(
    properties = "ISSUER_BROKER_SERVICE_TOKEN=issuer-distribution-payment-test-token")
class DistributionPaymentIntegrationTest extends IntegrationTestSupport {
  private static final UUID PROJECT = UUID.fromString("92000000-0000-4000-8000-000000000002");
  private static final UUID ACCOUNT = UUID.fromString("92000000-0000-4000-8000-000000000006");
  private static final UUID SECURITY = UUID.fromString("92000000-0000-4000-8000-000000000010");
  private static final String ROOT = "/api/v1/distributions";
  private static final String ISSUER = "Bearer issuer-distribution-payment-test-token";

  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate jdbc;
  @Autowired JwtTokenProvider tokens;
  @MockitoBean IssuerCompanyClient companies;
  private UUID recipient;

  @Test
  void 금액을_확정하고_요청을_받아_분배금을_한_번만_기록한다() throws Exception {
    // given
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    UUID company = UUID.randomUUID();
    jdbc.update(
        "UPDATE broker.project_reviews SET company_id=? WHERE external_project_id=?",
        company,
        PROJECT);
    given(companies.get(company))
        .willReturn(new CompanyState(company, Status.APPROVED, Instant.EPOCH, "Demo Corp"));
    String staff = staff();
    recipient = newAccount();
    UUID round = seed(10, "CALCULATED", 40);
    UUID zero = seed(11, "COMPLETED", 0);
    UUID request = UUID.randomUUID();
    String path = ROOT + "/" + round;
    jdbc.update(
        """
        INSERT INTO broker.cash_balances(account_id,confirmed_amount,reserved_amount) VALUES (?,1000,10)
        ON CONFLICT (account_id) DO UPDATE SET confirmed_amount=1000,reserved_amount=10
        """,
        recipient);

    // when
    mvc.perform(get(ROOT)).andExpect(status().isUnauthorized());
    mvc.perform(
            get(ROOT)
                .param("companyName", "corp")
                .param("productName", "WattON")
                .param("status", "CALCULATED")
                .header("Authorization", staff))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.counts.calculated").value(1))
        .andExpect(jsonPath("$.items[0].roundId").value(round.toString()));
    send(round, request, company, 0).andExpect(jsonPath("$.outcome").value("IGNORED"));
    post(staff, path + "/confirmations", "fraction", "{\"expectedVersion\":0.5}")
        .andExpect(status().isBadRequest());
    post(staff, path + "/confirmations", "wrong", "{\"expectedVersion\":1}")
        .andExpect(status().isConflict());
    post(staff, path + "/confirmations", "confirm", "{\"expectedVersion\":0}")
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.version").value(1));
    post(staff, path + "/confirmations", "confirm", "{\"expectedVersion\":0}")
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.version").value(1));
    post(staff, ROOT + "/" + zero + "/confirmations", "zero", "{\"expectedVersion\":0}")
        .andExpect(status().isConflict());
    send(round, request, company, 0).andExpect(jsonPath("$.outcome").value("IGNORED"));
    send(round, request, UUID.randomUUID(), 1).andExpect(jsonPath("$.outcome").value("IGNORED"));
    String message = event(round, request, company, 1);
    receive(message).andExpect(jsonPath("$.outcome").value("APPLIED"));
    receive(message).andExpect(jsonPath("$.outcome").value("DUPLICATE"));
    mvc.perform(
            get(ROOT)
                .param("status", "CONFIRMED")
                .param(
                    "confirmedDate",
                    Instant.now().atZone(ZoneId.of("Asia/Seoul")).toLocalDate().toString())
                .header("Authorization", staff))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].payoutRequestId").value(request.toString()));
    post(staff, path + "/payments", "different", payout(UUID.randomUUID()))
        .andExpect(status().isConflict());
    String winningKey = executeConcurrently(staff, path + "/payments", request);
    post(staff, path + "/payments", winningKey, payout(request))
        .andExpect(status().isAccepted())
        .andExpect(jsonPath("$.totalPaidAmount").value("40"));

    // then
    mvc.perform(get(path).header("Authorization", staff))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("COMPLETED"))
        .andExpect(jsonPath("$.issuerAmount").value("60"))
        .andExpect(jsonPath("$.history.length()").value(3));
    mvc.perform(get(path + "/payments").header("Authorization", staff).param("status", "PAID"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.lines.length()").value(1));
    mvc.perform(
            get("/api/v1/internal/issuer/securities/" + SECURITY + "/distributions")
                .header("Authorization", ISSUER)
                .header("X-Issuer-Project-Id", PROJECT.toString()))
        .andExpect(status().isOk())
        .andExpect(
            jsonPath("$.items[?(@.roundId == '%s')].paidAmount".formatted(round))
                .value(org.hamcrest.Matchers.hasItem("40")));
    assertThat(
            jdbc.queryForObject(
                """
                SELECT count(*) FROM broker.distribution_payments p
                JOIN broker.distribution_lines l ON l.id=p.line_id WHERE l.round_id=?
                """,
                Long.class,
                round))
        .isEqualTo(1);
    assertThat(confirmedCash()).isEqualTo("1040");
    assertThat(
            jdbc.queryForObject(
                "SELECT reserved_amount::text FROM broker.cash_balances WHERE account_id=?",
                String.class,
                recipient))
        .isEqualTo("10");
    assertHistoricalCredit(staff, company);
    assertPaymentRollback(staff, company);
  }

  private void assertHistoricalCredit(String staff, UUID company) throws Exception {
    UUID round = seed(13, "COMPLETED", 40);
    UUID request = UUID.randomUUID();
    jdbc.update(
        "INSERT INTO broker.payout_requests(id,round_id,requested_by,status) VALUES (?,?,?,'COMPLETED')",
        request,
        round,
        company);
    jdbc.update("UPDATE broker.distribution_lines SET status='PAID' WHERE round_id=?", round);
    UUID payment =
        jdbc.queryForObject(
            """
            INSERT INTO broker.distribution_payments(line_id,mock_payment_reference,paid_amount,status)
            SELECT id,'legacy-payment',payable_amount,'PAID' FROM broker.distribution_lines WHERE round_id=?
            RETURNING id
            """,
            UUID.class,
            round);
    String path = ROOT + "/" + round + "/payments";
    post(staff, path, "legacy-wrong-request", payout(UUID.randomUUID()))
        .andExpect(status().isConflict());
    assertThat(confirmedCash()).isEqualTo("1040");
    post(staff, path, "credit-legacy", payout(request)).andExpect(status().isAccepted());
    post(staff, path, "credit-legacy", payout(request)).andExpect(status().isAccepted());
    post(staff, path, "credit-legacy-again", payout(request)).andExpect(status().isConflict());
    assertThat(confirmedCash()).isEqualTo("1080");
    assertThat(
            jdbc.queryForObject(
                "SELECT signed_amount::text FROM broker.cash_ledger_entries WHERE source_id=? AND source_type='DISTRIBUTION_PAYMENT'",
                String.class,
                payment))
        .isEqualTo("40");
    assertThat(
            jdbc.queryForObject(
                "SELECT mock_payment_reference FROM broker.distribution_payments WHERE id=?",
                String.class,
                payment))
        .isEqualTo("legacy-payment");
  }

  private String confirmedCash() {
    return jdbc.queryForObject(
        "SELECT confirmed_amount::text FROM broker.cash_balances WHERE account_id=?",
        String.class,
        recipient);
  }

  private String executeConcurrently(String staff, String path, UUID request) throws Exception {
    var start = new CountDownLatch(1);
    try (var executor = Executors.newFixedThreadPool(2)) {
      var first =
          executor.submit(() -> {
            start.await();
            return post(staff, path, "pay-first", payout(request))
                .andReturn()
                .getResponse()
                .getStatus();
          });
      var second =
          executor.submit(() -> {
            start.await();
            return post(staff, path, "pay-second", payout(request))
                .andReturn()
                .getResponse()
                .getStatus();
          });
      start.countDown();
      int firstStatus = first.get(15, TimeUnit.SECONDS);
      assertThat(java.util.List.of(firstStatus, second.get(15, TimeUnit.SECONDS)))
          .containsExactlyInAnyOrder(202, 409);
      return firstStatus == 202 ? "pay-first" : "pay-second";
    }
  }

  private void assertPaymentRollback(String staff, UUID company) throws Exception {
    UUID round = seed(12, "CONFIRMED", 10);
    UUID request = UUID.randomUUID();
    UUID account = newAccount();
    UUID line =
        jdbc.queryForObject(
            """
            INSERT INTO broker.distribution_lines(round_id,account_id,eligible_quantity,payable_amount)
            VALUES (?,?,1,10) RETURNING id
            """,
            UUID.class,
            round,
            account);
    jdbc.update(
        """
        INSERT INTO broker.distribution_payments(line_id,mock_payment_reference,paid_amount,status)
        VALUES (?,'forced-collision',10,'PAID')
        """,
        line);
    send(round, request, company, 0).andExpect(jsonPath("$.outcome").value("APPLIED"));
    post(staff, ROOT + "/" + round + "/payments", "rollback", payout(request))
        .andExpect(status().is5xxServerError());
    assertThat(
            jdbc.queryForObject(
                "SELECT status FROM broker.distribution_rounds WHERE id=?", String.class, round))
        .isEqualTo("CONFIRMED");
    assertThat(
            jdbc.queryForObject(
                "SELECT status FROM broker.payout_requests WHERE id=?", String.class, request))
        .isEqualTo("REQUESTED");
    assertThat(
            jdbc.queryForObject(
                """
                SELECT count(*) FROM broker.distribution_payments p
                JOIN broker.distribution_lines l ON l.id=p.line_id WHERE l.round_id=?
                """,
                Long.class,
                round))
        .isEqualTo(1);
  }

  private UUID newAccount() {
    return jdbc.queryForObject(
        """
        INSERT INTO broker.securities_accounts (investor_id, institution_id)
        SELECT CAST(? AS uuid), institution_id FROM broker.securities_accounts WHERE id=? RETURNING id
        """,
        UUID.class,
        jdbc.queryForObject("INSERT INTO broker.investors DEFAULT VALUES RETURNING id", UUID.class),
        ACCOUNT);
  }

  private UUID seed(int day, String status, int amount) {
    UUID snapshot =
        jdbc.queryForObject(
            """
            INSERT INTO broker.ledger_snapshots(security_id,block_hash,block_number,ledger_version,total_supply)
            VALUES (?, '0x' || repeat(?,64), ?, ?, 2500) RETURNING id
            """,
            UUID.class,
            SECURITY,
            Integer.toHexString(day),
            day,
            day);
    UUID report =
        jdbc.queryForObject(
            """
            INSERT INTO broker.performance_reports(external_project_id,period_start,period_end,review_status,summary,submitted_at)
            VALUES (?,current_date,current_date,'APPROVED','demo',now()) RETURNING id
            """,
            UUID.class,
            PROJECT);
    UUID round =
        jdbc.queryForObject(
            """
            INSERT INTO broker.distribution_rounds
              (security_id,report_id,snapshot_id,record_at,timezone,distributable_amount,investor_share_bps,status)
            VALUES (?,?,?,date '2026-12-01' + cast(? as integer),'UTC',100,4000,?) RETURNING id
            """,
            UUID.class,
            SECURITY,
            report,
            snapshot,
            day,
            status);
    jdbc.update(
        """
        INSERT INTO broker.distribution_lines(round_id,account_id,eligible_quantity,payable_amount,status)
        VALUES (?,?,2500,?,?)
        """,
        round,
        recipient,
        amount,
        amount == 0 ? "ZERO_AMOUNT" : "PENDING");
    return round;
  }

  private String staff() {
    Long actor =
        jdbc.queryForObject(
            """
            INSERT INTO broker.users(login_id,role,status) VALUES ('distribution-payment-test','STAFF','ACTIVE')
            RETURNING id
            """,
            Long.class);
    return "Bearer " + tokens.issue(actor, "STAFF").value();
  }

  private ResultActions send(UUID round, UUID request, UUID company, long version)
      throws Exception {
    return receive(event(round, request, company, version));
  }

  private ResultActions receive(String event) throws Exception {
    return post(ISSUER, "/api/v1/internal/issuer/events", "unused", event)
        .andExpect(status().isOk());
  }

  private ResultActions post(String auth, String path, String key, String body) throws Exception {
    return mvc.perform(
        org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(path)
            .header("Authorization", auth)
            .header("Idempotency-Key", key)
            .contentType("application/json")
            .content(body));
  }

  private String event(UUID round, UUID request, UUID company, long version) {
    return """
    {"eventId":"%s","eventType":"PAYOUT_REQUESTED","aggregateId":"%s",
      "occurredAt":"2026-12-05T00:00:00Z","payload":{"payoutRequestId":"%s","roundId":"%s",
      "projectId":"%s","expectedVersion":%d,"requestedBy":"%s"}}
    """
        .formatted(UUID.randomUUID(), PROJECT, request, round, PROJECT, version, company);
  }

  private String payout(UUID id) {
    return "{\"payoutRequestId\":\"" + id + "\"}";
  }
}
