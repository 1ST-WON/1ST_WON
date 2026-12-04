package com.woncoin.broker.distribution;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.global.support.IntegrationTestSupport;
import java.nio.file.Files;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@Transactional
@TestPropertySource(
    properties = "MTS_BROKER_SERVICE_TOKEN=mts-test-service-token-for-local-http-only")
class DistributionReadIntegrationTest extends IntegrationTestSupport {
  private static final String URL = "/api/v1/internal/mts/distributions";
  private static final String TOKEN = "Bearer mts-test-service-token-for-local-http-only";
  private static final UUID ACCOUNT = UUID.fromString("92000000-0000-4000-8000-000000000006");
  private static final UUID SECURITY = UUID.fromString("92000000-0000-4000-8000-000000000010");

  @Autowired private JdbcTemplate jdbc;
  @Autowired private MockMvc mvc;

  @Test
  void 폐쇄된_본인_계좌의_확정_분배_명세만_조회하고_지급_상태의_변경을_반영한다() throws Exception {
    // given
    seed();
    UUID old = round(1);
    UUID recent = round(2);
    jdbc.update(
        "INSERT INTO broker.distribution_lines(round_id,account_id,eligible_quantity,payable_amount,status) VALUES (?,?,2500,3,'PENDING'),(?,?,2497,0,'ZERO_AMOUNT')",
        recent,
        ACCOUNT,
        old,
        ACCOUNT);
    jdbc.update("UPDATE broker.securities_accounts SET status='CLOSED' WHERE id=?", ACCOUNT);
    jdbc.update(
        "INSERT INTO broker.positions(account_id,security_id,confirmed_quantity) VALUES (?,?,999) ON CONFLICT (account_id,security_id) DO UPDATE SET confirmed_quantity=999",
        ACCOUNT,
        SECURITY);

    // when
    var page =
        mvc.perform(
            get(URL)
                .header("Authorization", TOKEN)
                .header("X-Mts-User-Id", "169")
                .param("securityId", SECURITY.toString())
                .param("size", "1"));
    var second =
        mvc.perform(
            get(URL)
                .header("Authorization", TOKEN)
                .header("X-Mts-User-Id", "169")
                .param("page", "1")
                .param("size", "1"));
    var pending =
        mvc.perform(
            get(URL + "/{id}", recent)
                .header("Authorization", TOKEN)
                .header("X-Mts-User-Id", "169"));
    jdbc.update("UPDATE broker.distribution_lines SET status='PAID' WHERE round_id=?", recent);
    var paid =
        mvc.perform(
            get(URL + "/{id}", recent)
                .header("Authorization", TOKEN)
                .header("X-Mts-User-Id", "169"));

    // then
    page.andExpect(status().isOk())
        .andExpect(jsonPath("$.totalCount").value(2))
        .andExpect(jsonPath("$.items[0].roundId").value(recent.toString()));
    second
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].paymentStatus").value("ZERO_AMOUNT"));
    pending
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.eligibleQuantity").value("2500"))
        .andExpect(jsonPath("$.payableAmount").value("3"))
        .andExpect(jsonPath("$.paymentStatus").value("PENDING"));
    paid.andExpect(status().isOk()).andExpect(jsonPath("$.paymentStatus").value("PAID"));
    mvc.perform(
            get(URL + "/{id}", recent)
                .header("Authorization", TOKEN)
                .header("X-Mts-User-Id", "170"))
        .andExpect(status().isNotFound())
        .andExpect(jsonPath("$.code").value("COMMON-004"));
    mvc.perform(
            get(URL + "/{id}", recent)
                .header("Authorization", TOKEN)
                .header("X-Mts-User-Id", "169")
                .param("securityId", UUID.randomUUID().toString()))
        .andExpect(status().isNotFound())
        .andExpect(jsonPath("$.code").value("COMMON-004"));
    mvc.perform(get(URL).header("Authorization", TOKEN).header("X-Mts-User-Id", "170"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalCount").value(0));
    mvc.perform(get(URL)).andExpect(status().isUnauthorized());
  }

  @Test
  void 폐쇄한_계좌가_있어도_같은_투자자의_두번째_계좌를_거부한다() throws Exception {
    // given
    seed();
    jdbc.update("UPDATE broker.securities_accounts SET status='CLOSED' WHERE id=?", ACCOUNT);

    // when
    var insert =
        catchThrowable(() ->
            jdbc.update(
                "INSERT INTO broker.securities_accounts(investor_id,institution_id) SELECT investor_id,institution_id FROM broker.securities_accounts WHERE id=?",
                ACCOUNT));

    // then
    assertThat(insert)
        .isInstanceOf(DuplicateKeyException.class)
        .hasMessageContaining("uk_securities_accounts_investor_id");
  }

  private void seed() throws Exception {
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    jdbc.update(
        "UPDATE broker.investors SET mts_user_id=169 WHERE id=(SELECT investor_id FROM broker.securities_accounts WHERE id=?)",
        ACCOUNT);
  }

  private UUID round(int day) {
    UUID snapshot =
        id(
            """
            INSERT INTO broker.ledger_snapshots(security_id,block_hash,block_number,ledger_version,total_supply)
            VALUES (?, '0x' || repeat(?,64), ?, ?, 2500) RETURNING id
            """,
            SECURITY,
            Integer.toString(day),
            day,
            day);
    UUID report =
        id(
            """
            INSERT INTO broker.performance_reports(external_project_id,period_start,period_end,review_status,summary,submitted_at)
            VALUES (gen_random_uuid(),current_date,current_date,'APPROVED','test',now()) RETURNING id
            """);
    return id(
        """
        INSERT INTO broker.distribution_rounds(security_id,report_id,snapshot_id,record_at,timezone,distributable_amount,investor_share_bps,status)
        VALUES (?,?,?,date '2026-12-01' + cast(? as integer),'UTC',3,4000,'CALCULATED') RETURNING id
        """,
        SECURITY,
        report,
        snapshot,
        day);
  }

  private UUID id(String sql, Object... args) {
    return jdbc.queryForObject(sql, UUID.class, args);
  }
}
