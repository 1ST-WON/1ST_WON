package com.woncoin.broker.offering;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.account.repository.InvestorReadinessRepository;
import com.woncoin.broker.global.support.IntegrationTestSupport;
import java.nio.file.Files;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@Transactional
@TestPropertySource(
    properties = "MTS_BROKER_SERVICE_TOKEN=mts-test-service-token-for-local-http-only")
class PublicOfferingIntegrationTest extends IntegrationTestSupport {

  private static final String URL = "/api/v1/internal/mts/offerings";
  private static final String TOKEN = "Bearer mts-test-service-token-for-local-http-only";
  private static final UUID BASE = UUID.fromString("92000000-0000-4000-8000-000000000009");

  @Autowired private MockMvc mvc;
  @Autowired private JdbcTemplate jdbc;
  @Autowired private InvestorReadinessRepository readiness;

  @Test
  void 공개_이력이_있는_공모만_일관된_순서로_페이지와_상태별로_조회한다() throws Exception {
    // given
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    jdbc.update("UPDATE broker.offerings SET published_at = NULL WHERE published_at IS NOT NULL");
    UUID open = addOffering("OPEN", true);
    UUID closed = addOffering("CLOSED", true);
    UUID cancelled = addOffering("CANCELLED", true);
    addOffering("CANCELLED", false);

    // when
    var first = mvc.perform(get(URL).header("Authorization", TOKEN).param("size", "1"));
    var second =
        mvc.perform(get(URL).header("Authorization", TOKEN).param("size", "1").param("page", "1"));
    var filtered =
        mvc.perform(get(URL).header("Authorization", TOKEN).param("status", "CANCELLED"));
    var drafts = mvc.perform(get(URL).header("Authorization", TOKEN).param("status", "DRAFT"));

    // then
    String earlier =
        open.toString().compareTo(closed.toString()) < 0 ? open.toString() : closed.toString();
    String later = earlier.equals(open.toString()) ? closed.toString() : open.toString();
    first
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalCount").value(3))
        .andExpect(jsonPath("$.items[0].offeringId").value(earlier));
    second.andExpect(status().isOk()).andExpect(jsonPath("$.items[0].offeringId").value(later));
    filtered
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalCount").value(1))
        .andExpect(jsonPath("$.items[0].offeringId").value(cancelled.toString()));
    drafts.andExpect(status().isOk()).andExpect(jsonPath("$.totalCount").value(0));
  }

  @Test
  void 공개_상세의_설명서_버전은_확인_기록과_같고_미공개와_없는_공모는_404다() throws Exception {
    // given
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    UUID completed = addOffering("COMPLETED", true);
    int version = readiness.disclosure(completed, Instant.now()).orElseThrow().version();

    // when
    var result = mvc.perform(get(URL + "/{id}", completed).header("Authorization", TOKEN));
    var hidden = mvc.perform(get(URL + "/{id}", BASE).header("Authorization", TOKEN));
    var absent = mvc.perform(get(URL + "/{id}", UUID.randomUUID()).header("Authorization", TOKEN));

    // then
    result
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.unitPrice").value("10000"))
        .andExpect(jsonPath("$.targetQuantity").value("10000"))
        .andExpect(jsonPath("$.riskSummary").value("원금 손실 위험"))
        .andExpect(jsonPath("$.disclosureVersion").value(version));
    hidden.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("COMMON-004"));
    absent.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("COMMON-004"));
  }

  @Test
  void 내부_공모_목록은_MTS_서비스_토큰이_필요하다() throws Exception {
    mvc.perform(get(URL)).andExpect(status().isUnauthorized());
  }

  private UUID addOffering(String status, boolean published) {
    return jdbc.queryForObject(
        """
        INSERT INTO broker.offerings(application_id, target_quantity, unit_price, subscription_limit,
          margin_rate_bps, title, disclosure_version, status, published_at, opens_at, closes_at, risk_summary)
        SELECT application_id, target_quantity, unit_price, subscription_limit, margin_rate_bps,
          title, 8, ?, CASE WHEN ? THEN now() - CASE WHEN ? = 'CANCELLED' THEN interval '4 days' ELSE interval '3 days' END END,
          now() - interval '2 days', now() - interval '1 day', '원금 손실 위험'
        FROM broker.offerings WHERE id = ? RETURNING id
        """,
        UUID.class,
        status,
        published,
        status,
        BASE);
  }
}
