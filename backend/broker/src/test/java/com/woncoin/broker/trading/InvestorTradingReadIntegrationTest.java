package com.woncoin.broker.trading;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.global.support.IntegrationTestSupport;
import java.nio.file.Files;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@Transactional
@TestPropertySource(
    properties = "MTS_BROKER_SERVICE_TOKEN=mts-test-service-token-for-local-http-only")
class InvestorTradingReadIntegrationTest extends IntegrationTestSupport {
  private static final String PREFIX = "/api/v1/internal/mts";
  private static final String TOKEN = "Bearer mts-test-service-token-for-local-http-only";
  private static final UUID ACCOUNT = UUID.fromString("92000000-0000-4000-8000-000000000006");
  private static final UUID SECURITY = UUID.fromString("92000000-0000-4000-8000-000000000010");
  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate jdbc;

  @Test
  void 본인_원화와_종목_잔고를_조회하고_타인의_계좌는_거절한다() throws Exception {
    // given
    seed();
    jdbc.update(
        "INSERT INTO broker.cash_balances(account_id,confirmed_amount,reserved_amount) VALUES (?,10000,3000)",
        ACCOUNT);
    jdbc.update(
        "INSERT INTO broker.positions(account_id,security_id,confirmed_quantity,reserved_quantity) VALUES (?,?,10,3)",
        ACCOUNT,
        SECURITY);

    // when
    var cash =
        mvc.perform(
            get(PREFIX + "/accounts/{id}/cash-balances", ACCOUNT)
                .header(HttpHeaders.AUTHORIZATION, TOKEN)
                .header("X-Mts-User-Id", "117"));
    var positions =
        mvc.perform(
            get(PREFIX + "/positions")
                .header(HttpHeaders.AUTHORIZATION, TOKEN)
                .header("X-Mts-User-Id", "117"));
    var detail =
        mvc.perform(
            get(PREFIX + "/positions/{id}", SECURITY)
                .header(HttpHeaders.AUTHORIZATION, TOKEN)
                .header("X-Mts-User-Id", "117"));
    var foreign =
        mvc.perform(
            get(PREFIX + "/positions/{id}", SECURITY)
                .param("accountId", ACCOUNT.toString())
                .header(HttpHeaders.AUTHORIZATION, TOKEN)
                .header("X-Mts-User-Id", "118"));

    // then
    cash.andExpect(status().isOk())
        .andExpect(jsonPath("$.availableAmount").value("7000"))
        .andExpect(jsonPath("$.withdrawableAmount").value("7000"))
        .andExpect(jsonPath("$.reservedAmount").value("3000"));
    positions
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalCount").value(1))
        .andExpect(jsonPath("$.items[0].availableQuantity").value("7"));
    detail.andExpect(status().isOk()).andExpect(jsonPath("$.confirmedQuantity").value("10"));
    foreign.andExpect(status().isNotFound());
  }

  @Test
  void 활성_계좌가_여러_개면_계좌를_지정하고_거래_종목은_현재_상태를_반환한다() throws Exception {
    // given
    seed();
    jdbc.update(
        """
        INSERT INTO broker.securities_accounts(investor_id,institution_id,status)
        SELECT investor_id,institution_id,'ACTIVE' FROM broker.securities_accounts WHERE id=?
        """,
        ACCOUNT);
    jdbc.update(
        "UPDATE broker.securities SET lifecycle_status='ISSUED',trading_status='OPEN' WHERE id=?",
        SECURITY);

    // when
    var ambiguous =
        mvc.perform(
            get(PREFIX + "/positions")
                .header(HttpHeaders.AUTHORIZATION, TOKEN)
                .header("X-Mts-User-Id", "117"));
    var open =
        mvc.perform(
            get(PREFIX + "/tradable-securities")
                .header(HttpHeaders.AUTHORIZATION, TOKEN)
                .header("X-Mts-User-Id", "117"));
    jdbc.update("UPDATE broker.securities SET trading_status='CLOSED' WHERE id=?", SECURITY);
    var closed =
        mvc.perform(
            get(PREFIX + "/tradable-securities/{id}", SECURITY)
                .header(HttpHeaders.AUTHORIZATION, TOKEN)
                .header("X-Mts-User-Id", "117"));

    // then
    ambiguous.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("COMMON-001"));
    open.andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].securityId").value(SECURITY.toString()))
        .andExpect(jsonPath("$.items[0].feeRateBps").value(20));
    closed.andExpect(status().isOk()).andExpect(jsonPath("$.tradingStatus").value("CLOSED"));
  }

  private void seed() throws Exception {
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    jdbc.update(
        """
        UPDATE broker.investors SET status='ACTIVE',mts_user_id=117
        WHERE id=(SELECT investor_id FROM broker.securities_accounts WHERE id=?)
        """,
        ACCOUNT);
    jdbc.update("UPDATE broker.securities_accounts SET status='ACTIVE' WHERE id=?", ACCOUNT);
  }
}
