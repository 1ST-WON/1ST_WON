package com.woncoin.broker.issuerreport;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.broker.global.support.IntegrationTestSupport;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

// 토큰 설정을 IssuerReportRepositoryIntegrationTest와 똑같이 둬야 스프링 컨텍스트를 함께 쓴다.
// 다른 테스트가 커밋한 행과 섞이지 않게 테스트마다 무작위 사업 ID로 사업→심사→발행 신청→공모→종목을 새로 만든다.
@Transactional
@TestPropertySource(
    properties = {
      "ISSUER_BROKER_SERVICE_TOKEN=" + IssuerReadIntegrationTest.ISSUER_TOKEN,
      "MTS_BROKER_SERVICE_TOKEN=" + IssuerReadIntegrationTest.MTS_TOKEN
    })
class IssuerReadIntegrationTest extends IntegrationTestSupport {
  static final String ISSUER_TOKEN = "issuer-fixture-auth-126-000000000000";
  static final String MTS_TOKEN = "mts-fixture-auth-126-000000000000000";
  private static final String BASE = "/api/v1/internal/issuer/";
  private static final String MAX_UINT256 =
      "115792089237316195423570985008687907853269984665640564039457584007913129639935";

  @Autowired JdbcTemplate jdbc;
  @Autowired MockMvc mvc;

  @ParameterizedTest
  @ValueSource(
      strings = {
        "projects/%s/reviews",
        "projects/%s/valuations",
        "offerings/%s/subscription-summary",
        "securities/%s/distributions"
      })
  void 서비스_토큰이_없거나_틀리거나_MTS_토큰이면_401이다(String template) throws Exception {
    // given
    Chain chain = chain();
    String path = BASE + chain.path(template);
    // when
    ResultActions missing = mvc.perform(get(path).header("X-Issuer-Project-Id", chain.project()));
    ResultActions wrong =
        mvc.perform(
            get(path)
                .header("Authorization", "Bearer " + ISSUER_TOKEN + "x")
                .header("X-Issuer-Project-Id", chain.project()));
    ResultActions mts =
        mvc.perform(
            get(path)
                .header("Authorization", "Bearer " + MTS_TOKEN)
                .header("X-Issuer-Project-Id", chain.project()));
    // then
    missing.andExpect(status().isUnauthorized());
    wrong.andExpect(status().isUnauthorized());
    mts.andExpect(status().isUnauthorized());
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "projects/%s/reviews",
        "projects/%s/valuations",
        "offerings/%s/subscription-summary",
        "securities/%s/distributions"
      })
  void 올바른_토큰이어도_POST는_거절한다(String template) throws Exception {
    // given
    Chain chain = chain();
    // when
    ResultActions result =
        mvc.perform(
            post(BASE + chain.path(template))
                .header("Authorization", "Bearer " + ISSUER_TOKEN)
                .header("X-Issuer-Project-Id", chain.project()));
    // then
    result.andExpect(status().isUnauthorized());
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "projects/%s/reviews",
        "projects/%s/valuations",
        "offerings/%s/subscription-summary",
        "securities/%s/distributions"
      })
  void 프로젝트_헤더가_리소스의_프로젝트와_다르면_404다(String template) throws Exception {
    // given
    Chain chain = chain();
    // when
    ResultActions result = request(chain.path(template), UUID.randomUUID());
    // then
    result.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("COMMON-004"));
  }

  @ParameterizedTest
  @ValueSource(
      strings = {"projects/%s/reviews", "projects/%s/valuations", "securities/%s/distributions"})
  void 잘못된_페이지보다_프로젝트_헤더_불일치를_먼저_확인한다(String template) throws Exception {
    // given
    Chain chain = chain();
    String path = chain.path(template + "?page=-1");
    String invalidPath = template.formatted("not-a-uuid") + "?page=-1";
    UUID foreignProject = UUID.randomUUID();
    // when
    ResultActions foreign = request(path, foreignProject);
    ResultActions matching = request(path, chain.project());
    ResultActions malformed = request(invalidPath, foreignProject);
    ResultActions unauthenticated =
        mvc.perform(get(BASE + invalidPath).header("X-Issuer-Project-Id", foreignProject));
    // then
    foreign.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("COMMON-004"));
    matching.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("COMMON-001"));
    malformed.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("COMMON-001"));
    unauthenticated.andExpect(status().isUnauthorized());
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "projects/%s/reviews",
        "projects/%s/valuations",
        "offerings/%s/subscription-summary",
        "securities/%s/distributions"
      })
  void 프로젝트_헤더가_없으면_400이다(String template) throws Exception {
    // given
    Chain chain = chain();
    // when
    ResultActions result =
        mvc.perform(
            get(BASE + chain.path(template)).header("Authorization", "Bearer " + ISSUER_TOKEN));
    // then
    result.andExpect(status().isBadRequest());
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "page=-1",
        "page=%2B1",
        "page=01",
        "page=%201",
        "page=1%20",
        "page=a",
        "page=2147483648",
        "size=0",
        "size=101",
        "size=%2B5",
        "size=05",
        "size=1.0",
        "size=a",
        "page=1&page=2",
        "size=1&size=2",
        "page=21474837&size=100",
        "page=1073741824&size=2"
      })
  void 목록_페이지_조건이_CEO_004_규칙에_맞지_않으면_400_COMMON_001이다(String query) throws Exception {
    // given
    Chain chain = chain();
    // when
    ResultActions reviews = request(chain.path("projects/%s/reviews?" + query), chain.project());
    ResultActions valuations =
        request(chain.path("projects/%s/valuations?" + query), chain.project());
    ResultActions distributions =
        request(chain.path("securities/%s/distributions?" + query), chain.project());
    // then
    reviews.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("COMMON-001"));
    valuations.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("COMMON-001"));
    distributions
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.code").value("COMMON-001"));
  }

  @ParameterizedTest
  @ValueSource(
      strings = {"projects/%s/reviews", "projects/%s/valuations", "securities/%s/distributions"})
  void 빈_값은_기본값이고_헤더와_접두사_파라미터는_페이지에_쓰지_않는다(String template) throws Exception {
    // given
    Chain chain = chain();
    // when
    ResultActions empty = request(chain.path(template + "?page=&size="), chain.project());
    ResultActions headers =
        mvc.perform(
            get(BASE + chain.path(template))
                .header("Authorization", "Bearer " + ISSUER_TOKEN)
                .header("X-Issuer-Project-Id", chain.project())
                .header("page", "3")
                .header("size", "abc"));
    ResultActions prefixed =
        request(chain.path(template + "?!page=5&!size=7&_page=x&_size=y"), chain.project());
    // then
    for (ResultActions result : new ResultActions[] {empty, headers, prefixed}) {
      result
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.page").value(0))
          .andExpect(jsonPath("$.size").value(20));
    }
  }

  @Test
  void 오프셋이_정수_한도인_페이지_조건은_받는다() throws Exception {
    // given
    Chain chain = chain();
    // when
    ResultActions result =
        request(chain.path("projects/%s/valuations?page=2147483647&size=1"), chain.project());
    // then
    result
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items").isEmpty())
        .andExpect(jsonPath("$.page").value(2147483647))
        .andExpect(jsonPath("$.size").value(1))
        .andExpect(jsonPath("$.totalCount").value(0));
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "projects/%s/reviews",
        "projects/%s/valuations",
        "offerings/%s/subscription-summary",
        "securities/%s/distributions",
        "offerings/%s/project",
        "securities/%s/project",
        "offerings/%s/allocation-results",
        "securities/%s/issuance-results",
        "securities/%s/funding-settlements",
        "securities/%s/overview",
        "securities/%s/rights-summary",
        "securities/%s/rights-events",
        "securities/%s/trading-summary",
        "securities/%s/closeout"
      })
  void 경로_ID가_표준_UUID_형식이_아니면_400_COMMON_001이다(String template) throws Exception {
    // given
    Chain chain = chain();
    // when
    ResultActions unparsable = request(template.formatted("not-a-uuid"), chain.project());
    ResultActions shortGroups = request(template.formatted("1-1-1-1-1"), chain.project());
    // then
    unparsable.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("COMMON-001"));
    shortGroups
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.code").value("COMMON-001"));
  }

  @Test
  void 없는_공모와_종목은_404다() throws Exception {
    // given
    Chain chain = chain();
    // when
    ResultActions offering =
        request("offerings/" + UUID.randomUUID() + "/subscription-summary", chain.project());
    ResultActions security =
        request("securities/" + UUID.randomUUID() + "/distributions", chain.project());
    // then
    offering.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("COMMON-004"));
    security.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("COMMON-004"));
  }

  @Test
  void 심사와_가치평가가_없는_사업은_빈_목록이다() throws Exception {
    // given
    UUID unknown = UUID.randomUUID();
    // when
    ResultActions reviews = request("projects/" + unknown + "/reviews", unknown);
    ResultActions valuations = request("projects/" + unknown + "/valuations", unknown);
    // then
    reviews
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items").isEmpty())
        .andExpect(jsonPath("$.page").value(0))
        .andExpect(jsonPath("$.size").value(20))
        .andExpect(jsonPath("$.totalCount").value(0));
    valuations
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items").isEmpty())
        .andExpect(jsonPath("$.totalCount").value(0));
  }

  @Test
  void 심사는_마지막_결정_시각_내림차순이고_결정이_없으면_사유와_시각이_null이다() throws Exception {
    // given
    UUID project = UUID.randomUUID();
    UUID approved = review(project, "APPROVED");
    action(approved, "SUBMIT", null, "5 hours");
    action(approved, "APPROVE", "승인", "4 hours");
    UUID latest = review(project, "UNDER_REVIEW");
    action(latest, "REQUEST_SUPPLEMENT", "보완 필요", "3 hours");
    action(latest, "REJECT", "반려", "1 hour");
    action(latest, "SUBMIT", null, "30 minutes");
    UUID pending = review(project, "RECEIVED");
    action(pending, "SUBMIT", null, "10 minutes");
    action(review(UUID.randomUUID(), "APPROVED"), "APPROVE", "다른 사업", "1 minute");
    // when
    ResultActions first = request("projects/" + project + "/reviews?size=2", project);
    ResultActions last = request("projects/" + project + "/reviews?page=1&size=2", project);
    ResultActions beyond = request("projects/" + project + "/reviews?page=5&size=2", project);
    // then
    first
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalCount").value(3))
        .andExpect(jsonPath("$.page").value(0))
        .andExpect(jsonPath("$.size").value(2))
        .andExpect(jsonPath("$.items.length()").value(2))
        .andExpect(jsonPath("$.items[0].reviewId").value(pending.toString()))
        .andExpect(jsonPath("$.items[0].status").value("RECEIVED"))
        .andExpect(jsonPath("$.items[1].reviewId").value(latest.toString()))
        .andExpect(jsonPath("$.items[1].status").value("UNDER_REVIEW"))
        .andExpect(jsonPath("$.items[1].reason").value("반려"))
        .andExpect(jsonPath("$.items[1].decidedAt").isString());
    nullField(first, "$.items[0]", "reason");
    nullField(first, "$.items[0]", "decidedAt");
    last.andExpect(jsonPath("$.items.length()").value(1))
        .andExpect(jsonPath("$.items[0].reviewId").value(approved.toString()))
        .andExpect(jsonPath("$.items[0].reason").value("승인"))
        .andExpect(jsonPath("$.totalCount").value(3));
    beyond.andExpect(jsonPath("$.items").isEmpty()).andExpect(jsonPath("$.totalCount").value(3));
  }

  @Test
  void 결정_시각이_같은_심사는_id_오름차순이다() throws Exception {
    // given
    UUID project = UUID.randomUUID();
    UUID a = review(project, "APPROVED");
    UUID b = review(project, "APPROVED");
    decide(a, "APPROVE", "가", "2026-12-01T00:00:00Z");
    decide(b, "APPROVE", "나", "2026-12-01T00:00:00Z");
    // when
    ResultActions result = request("projects/" + project + "/reviews", project);
    // then
    result
        .andExpect(jsonPath("$.totalCount").value(2))
        .andExpect(jsonPath("$.items.length()").value(2))
        .andExpect(jsonPath("$.items[0].reviewId").value(smaller(a, b).toString()))
        .andExpect(jsonPath("$.items[1].reviewId").value(bigger(a, b).toString()));
  }

  @Test
  void 같은_심사의_결정_시각이_같으면_결정_id가_큰_행의_사유를_쓴다() throws Exception {
    // given
    UUID project = UUID.randomUUID();
    UUID target = review(project, "SUPPLEMENT_REQUIRED");
    UUID first = decide(target, "REJECT", "반려 사유", "2026-12-01T00:00:00Z");
    UUID second = decide(target, "REQUEST_SUPPLEMENT", "보완 사유", "2026-12-01T00:00:00Z");
    String expected = bigger(first, second).equals(first) ? "반려 사유" : "보완 사유";
    // when
    ResultActions result = request("projects/" + project + "/reviews", project);
    // then
    result
        .andExpect(jsonPath("$.totalCount").value(1))
        .andExpect(jsonPath("$.items[0].reviewId").value(target.toString()))
        .andExpect(jsonPath("$.items[0].reason").value(expected))
        .andExpect(jsonPath("$.items[0].decidedAt").value("2026-12-01T00:00:00Z"));
  }

  @Test
  void 가치평가는_평가_시각_내림차순이고_DB_결과를_status로_준다() throws Exception {
    // given
    UUID project = UUID.randomUUID();
    UUID review = review(project, "APPROVED");
    UUID older = valuation(review, "1000", "REJECTED", "부족", "2026-11-01T00:00:00Z");
    UUID newer = valuation(review, "9999999999999999999", "APPROVED", "적정", "2026-12-01T00:00:00Z");
    // when
    ResultActions first = request("projects/" + project + "/valuations?size=1", project);
    ResultActions second = request("projects/" + project + "/valuations?page=1&size=1", project);
    // then
    first
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalCount").value(2))
        .andExpect(jsonPath("$.items.length()").value(1))
        .andExpect(jsonPath("$.items[0].valuationId").value(newer.toString()))
        .andExpect(jsonPath("$.items[0].estimatedValue").value("9999999999999999999"))
        .andExpect(jsonPath("$.items[0].status").value("APPROVED"))
        .andExpect(jsonPath("$.items[0].summary").value("적정"));
    second
        .andExpect(jsonPath("$.totalCount").value(2))
        .andExpect(jsonPath("$.items[0].valuationId").value(older.toString()))
        .andExpect(jsonPath("$.items[0].estimatedValue").value("1000"))
        .andExpect(jsonPath("$.items[0].status").value("REJECTED"));
  }

  @Test
  void 평가_시각이_같은_가치평가는_id_오름차순이다() throws Exception {
    // given
    UUID project = UUID.randomUUID();
    UUID review = review(project, "APPROVED");
    UUID a = valuation(review, "1", "APPROVED", "가", "2026-12-01T00:00:00Z");
    UUID b = valuation(review, "2", "APPROVED", "나", "2026-12-01T00:00:00Z");
    // when
    ResultActions result = request("projects/" + project + "/valuations", project);
    // then
    result
        .andExpect(jsonPath("$.totalCount").value(2))
        .andExpect(jsonPath("$.items[0].valuationId").value(smaller(a, b).toString()))
        .andExpect(jsonPath("$.items[1].valuationId").value(bigger(a, b).toString()));
  }

  @Test
  void 청약_집계는_INVALID와_CANCELLED만_빼고_서로_다른_계좌_수를_센다() throws Exception {
    // given
    Chain chain = chain();
    jdbc.update(
        "UPDATE broker.offerings SET status='OPEN',opens_at=timestamptz '2026-12-01T00:00:00Z',closes_at=timestamptz '2026-12-08T00:00:00Z' WHERE id=?",
        chain.offering());
    UUID first = account();
    UUID second = account();
    UUID third = account();
    subscribe(chain.offering(), first, "3", "VALID");
    subscribe(chain.offering(), first, "4", "RECEIVED");
    subscribe(chain.offering(), first, "100", "INVALID");
    subscribe(chain.offering(), second, "5", "ALLOCATED");
    subscribe(chain.offering(), third, "50", "CANCELLED");
    // when
    ResultActions result =
        request("offerings/" + chain.offering() + "/subscription-summary", chain.project());
    // then
    result
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.offeringId").value(chain.offering().toString()))
        .andExpect(jsonPath("$.status").value("OPEN"))
        .andExpect(jsonPath("$.unitPrice").value("10000"))
        .andExpect(jsonPath("$.targetQuantity").value("10000"))
        .andExpect(jsonPath("$.opensAt").value("2026-12-01T00:00:00Z"))
        .andExpect(jsonPath("$.closesAt").value("2026-12-08T00:00:00Z"))
        .andExpect(jsonPath("$.subscribedQuantity").value("12"))
        .andExpect(jsonPath("$.enrollmentCount").value(2));
  }

  @Test
  void 청약_수량이_78자리여도_자릿값을_잃지_않고_문자열로_준다() throws Exception {
    // given
    Chain chain = chain();
    jdbc.update(
        "UPDATE broker.offerings SET target_quantity=CAST(? AS numeric),subscription_limit=CAST(? AS numeric) WHERE id=?",
        MAX_UINT256,
        MAX_UINT256,
        chain.offering());
    subscribe(chain.offering(), account(), MAX_UINT256, "VALID");
    // when
    ResultActions result =
        request("offerings/" + chain.offering() + "/subscription-summary", chain.project());
    // then
    result
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.targetQuantity").isString())
        .andExpect(jsonPath("$.targetQuantity").value(MAX_UINT256))
        .andExpect(jsonPath("$.subscribedQuantity").isString())
        .andExpect(jsonPath("$.subscribedQuantity").value(MAX_UINT256))
        .andExpect(jsonPath("$.enrollmentCount").value(1));
  }

  @Test
  void 청약이_없으면_집계는_0이고_일정이_없으면_null이다() throws Exception {
    // given
    Chain chain = chain();
    // when
    ResultActions result =
        request("offerings/" + chain.offering() + "/subscription-summary", chain.project());
    // then
    result
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("DRAFT"))
        .andExpect(jsonPath("$.subscribedQuantity").value("0"))
        .andExpect(jsonPath("$.enrollmentCount").value(0));
    nullField(result, "$", "opensAt");
    nullField(result, "$", "closesAt");
  }

  @Test
  void 분배_회차는_기준일_내림차순이고_지급_행과_PAID_지급만_합산한다() throws Exception {
    // given
    Chain chain = chain();
    UUID report = report(chain.project());
    UUID snapshot = snapshot(chain.security());
    UUID paid = round(chain.security(), report, snapshot, "PAYING", "2026-11-01T00:00:00Z");
    UUID fresh = round(chain.security(), report, snapshot, "PENDING", "2026-12-01T00:00:00Z");
    UUID first = line(paid, account(), 700);
    UUID second = line(paid, account(), 300);
    payment(first, 700, "PAID");
    payment(second, 300, "FAILED");
    jdbc.update("UPDATE broker.distribution_rounds SET version=2 WHERE id=?", paid);
    UUID request =
        id(
            "INSERT INTO broker.payout_requests(round_id,requested_by,status) VALUES (?,?,'PROCESSING') RETURNING id",
            paid,
            UUID.randomUUID());
    // when
    ResultActions newest =
        request("securities/" + chain.security() + "/distributions?size=1", chain.project());
    ResultActions older =
        request("securities/" + chain.security() + "/distributions?page=1&size=1", chain.project());
    // then
    newest
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalCount").value(2))
        .andExpect(jsonPath("$.items.length()").value(1))
        .andExpect(jsonPath("$.items[0].roundId").value(fresh.toString()))
        .andExpect(jsonPath("$.items[0].status").value("PENDING"))
        .andExpect(jsonPath("$.items[0].recordAt").value("2026-12-01T00:00:00Z"))
        .andExpect(jsonPath("$.items[0].totalPayableAmount").value("0"))
        .andExpect(jsonPath("$.items[0].paidAmount").value("0"))
        .andExpect(jsonPath("$.items[0].version").value(0));
    nullField(newest, "$.items[0]", "payoutRequestId");
    older
        .andExpect(jsonPath("$.totalCount").value(2))
        .andExpect(jsonPath("$.items[0].roundId").value(paid.toString()))
        .andExpect(jsonPath("$.items[0].totalPayableAmount").value("1000"))
        .andExpect(jsonPath("$.items[0].paidAmount").value("700"))
        .andExpect(jsonPath("$.items[0].version").value(2))
        .andExpect(jsonPath("$.items[0].payoutRequestId").value(request.toString()));
  }

  @Test
  void 기준일이_같은_분배_회차는_id_오름차순이다() throws Exception {
    // given
    Chain chain = chain();
    UUID report = report(chain.project());
    UUID snapshot = snapshot(chain.security());
    UUID a = round(chain.security(), report, snapshot, "PENDING", "2026-12-01T00:00:00Z");
    UUID b = round(chain.security(), report, snapshot, "PENDING", "2026-12-01T00:00:00Z");
    // when
    ResultActions result =
        request("securities/" + chain.security() + "/distributions", chain.project());
    // then
    result
        .andExpect(jsonPath("$.totalCount").value(2))
        .andExpect(jsonPath("$.items[0].roundId").value(smaller(a, b).toString()))
        .andExpect(jsonPath("$.items[1].roundId").value(bigger(a, b).toString()));
  }

  @Test
  void 분배_회차가_없으면_빈_목록이다() throws Exception {
    // given
    Chain chain = chain();
    // when
    ResultActions result =
        request("securities/" + chain.security() + "/distributions", chain.project());
    // then
    result
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items").isEmpty())
        .andExpect(jsonPath("$.totalCount").value(0));
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "contracts/%s/project",
        "distributions/%s/project",
        "distributions/%s",
        "projects/%s/contracts",
        "offerings/%s/subscription-trends",
        "projects/%s/performance-reports"
      })
  void 새_조회도_서비스_토큰이_없거나_틀리거나_MTS_토큰이거나_POST면_401이다(String template) throws Exception {
    // given
    Flow flow = flow();
    String path = BASE + flow.path(template);
    // when
    ResultActions missing = mvc.perform(get(path).header("X-Issuer-Project-Id", flow.project()));
    ResultActions wrong =
        mvc.perform(
            get(path)
                .header("Authorization", "Bearer " + ISSUER_TOKEN + "x")
                .header("X-Issuer-Project-Id", flow.project()));
    ResultActions mts =
        mvc.perform(
            get(path)
                .header("Authorization", "Bearer " + MTS_TOKEN)
                .header("X-Issuer-Project-Id", flow.project()));
    ResultActions posted =
        mvc.perform(
            post(path)
                .header("Authorization", "Bearer " + ISSUER_TOKEN)
                .header("X-Issuer-Project-Id", flow.project()));
    // then
    missing.andExpect(status().isUnauthorized());
    wrong.andExpect(status().isUnauthorized());
    mts.andExpect(status().isUnauthorized());
    posted.andExpect(status().isUnauthorized());
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "contracts/%s/project",
        "distributions/%s/project",
        "distributions/%s",
        "projects/%s/contracts",
        "offerings/%s/subscription-trends",
        "projects/%s/performance-reports"
      })
  void 새_조회도_경로_ID가_표준_UUID_형식이_아니면_400_COMMON_001이다(String template) throws Exception {
    // given
    Flow flow = flow();
    // when
    ResultActions unparsable = request(template.formatted("not-a-uuid"), flow.project());
    ResultActions shortGroups = request(template.formatted("1-1-1-1-1"), flow.project());
    // then
    unparsable.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("COMMON-001"));
    shortGroups
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.code").value("COMMON-001"));
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "distributions/%s",
        "projects/%s/contracts",
        "offerings/%s/subscription-trends",
        "projects/%s/performance-reports"
      })
  void 새_조회도_프로젝트_헤더가_다르면_404이고_헤더가_없으면_400이다(String template) throws Exception {
    // given
    Flow flow = flow();
    // when
    ResultActions foreign = request(flow.path(template), UUID.randomUUID());
    ResultActions headerless =
        mvc.perform(
            get(BASE + flow.path(template)).header("Authorization", "Bearer " + ISSUER_TOKEN));
    // then
    foreign.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("COMMON-004"));
    headerless.andExpect(status().isBadRequest());
  }

  @Test
  void 계약과_분배_회차로_사업을_찾고_없으면_404다() throws Exception {
    // given
    Flow flow = flow();
    // when
    ResultActions contract = unscoped("contracts/" + flow.contract() + "/project");
    ResultActions round = unscoped("distributions/" + flow.round() + "/project");
    ResultActions missingContract = unscoped("contracts/" + UUID.randomUUID() + "/project");
    ResultActions missingRound = unscoped("distributions/" + UUID.randomUUID() + "/project");
    // then
    contract
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.projectId").value(flow.project().toString()));
    round
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.projectId").value(flow.project().toString()));
    missingContract
        .andExpect(status().isNotFound())
        .andExpect(jsonPath("$.code").value("COMMON-004"));
    missingRound.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("COMMON-004"));
  }

  @Test
  void 분배_회차_단건은_상태와_버전만_준다() throws Exception {
    // given
    Flow flow = flow();
    jdbc.update(
        "UPDATE broker.distribution_rounds SET status='CONFIRMED',version=7 WHERE id=?",
        flow.round());
    // when
    ResultActions result = request("distributions/" + flow.round(), flow.project());
    ResultActions missing = request("distributions/" + UUID.randomUUID(), flow.project());
    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"roundId\":\"" + flow.round() + "\",\"status\":\"CONFIRMED\",\"version\":7}",
                    JsonCompareMode.STRICT));
    missing.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("COMMON-004"));
  }

  @Test
  void 사업의_현재_계약은_가장_높은_버전이고_terms는_null이다() throws Exception {
    // given
    Flow flow = flow();
    jdbc.update(
        "UPDATE broker.investment_contracts SET status='SUPERSEDED' WHERE id=?", flow.contract());
    UUID current = contract(flow.application(), 1, "PROPOSED");
    // when
    ResultActions result = request("projects/" + flow.project() + "/contracts", flow.project());
    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"contractId\":\""
                        + current
                        + "\",\"version\":1,\"terms\":null,\"status\":\"PROPOSED\",\"acceptedAt\":null}",
                    JsonCompareMode.STRICT));
  }

  @Test
  void 현재_계약은_가장_최근_발행_신청의_계약이고_옛_신청의_더_높은_버전보다_앞선다() throws Exception {
    // given
    Flow flow = flow();
    jdbc.update("UPDATE broker.investment_contracts SET version=2 WHERE id=?", flow.contract());
    UUID current = contract(reapply(flow.application()), 0, "PROPOSED");
    // when
    ResultActions result = request("projects/" + flow.project() + "/contracts", flow.project());
    ResultActions project = unscoped("contracts/" + current + "/project");
    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"contractId\":\""
                        + current
                        + "\",\"version\":0,\"terms\":null,\"status\":\"PROPOSED\",\"acceptedAt\":null}",
                    JsonCompareMode.STRICT));
    project
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.projectId").value(flow.project().toString()));
  }

  @Test
  void 재신청한_발행_신청에_아직_계약이_없으면_옛_신청의_계약을_주지_않고_404다() throws Exception {
    // given
    Flow flow = flow();
    reapply(flow.application());
    // when
    ResultActions result = request("projects/" + flow.project() + "/contracts", flow.project());
    // then
    result.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("COMMON-004"));
  }

  @Test
  void 동의한_계약은_동의_시각을_주고_계약이_없는_사업은_404다() throws Exception {
    // given
    Flow flow = flow();
    jdbc.update(
        "UPDATE broker.investment_contracts SET status='ACCEPTED',accepted_by=1,accepted_at=timestamptz '2026-12-01T00:00:00Z' WHERE id=?",
        flow.contract());
    UUID empty = UUID.randomUUID();
    // when
    ResultActions accepted = request("projects/" + flow.project() + "/contracts", flow.project());
    ResultActions missing = request("projects/" + empty + "/contracts", empty);
    // then
    accepted
        .andExpect(jsonPath("$.status").value("ACCEPTED"))
        .andExpect(jsonPath("$.acceptedAt").value("2026-12-01T00:00:00Z"));
    missing.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("COMMON-004"));
  }

  @Test
  void 청약_추이는_공모_시작일부터_끝난_날만_고유_투자자_5명이_되는_날_칸을_닫고_5명_미만_끝_구간은_빼고_누적한다() throws Exception {
    // given
    Flow flow = flow();
    openedDaysAgo(flow.offering(), 3);
    UUID a = account();
    UUID b = account();
    UUID c = account();
    subscribeOn(flow.offering(), a, "1", "VALID", 3);
    subscribeOn(flow.offering(), a, "2", "VALID", 3);
    subscribeOn(flow.offering(), a, "3", "RECEIVED", 3);
    subscribeOn(flow.offering(), b, "4", "ALLOCATED", 3);
    subscribeOn(flow.offering(), c, "5", "VALID", 3);
    subscribeOn(flow.offering(), account(), "100", "INVALID", 3);
    subscribeOn(flow.offering(), account(), "100", "CANCELLED", 3);
    subscribeOn(flow.offering(), account(), "6", "VALID", 2);
    subscribeOn(flow.offering(), account(), "7", "VALID", 2);
    subscribeOn(flow.offering(), a, "8", "VALID", 1);
    subscribeOn(flow.offering(), account(), "1000", "VALID", 0);
    // when
    ResultActions result =
        request("offerings/" + flow.offering() + "/subscription-trends", flow.project());
    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"opensAt\":\""
                        + kstMidnight(3)
                        + "\",\"items\":[{\"bucketAt\":\""
                        + kstMidnight(3)
                        + "\",\"cumulativeQuantity\":\"28\",\"cumulativeAmount\":\"280000\"}]}",
                    JsonCompareMode.STRICT));
  }

  @Test
  void 청약_추이는_투자자가_모두_5명_미만이면_빈_목록이다() throws Exception {
    // given
    Flow flow = flow();
    openedDaysAgo(flow.offering(), 2);
    for (int i = 0; i < 4; i++) {
      subscribeOn(flow.offering(), account(), "1", "VALID", 1);
    }
    // when
    ResultActions result =
        request("offerings/" + flow.offering() + "/subscription-trends", flow.project());
    // then
    result.andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
  }

  @Test
  void 청약_추이는_공모_일정이_없으면_opensAt이_null이고_빈_목록이다() throws Exception {
    // given
    Flow flow = flow();
    // when
    ResultActions result =
        request("offerings/" + flow.offering() + "/subscription-trends", flow.project());
    // then
    result.andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
    nullField(result, "$", "opensAt");
  }

  @Test
  void 실적_보고서는_제출_시각_내림차순이고_검토_상태와_사유를_준다() throws Exception {
    // given
    Flow flow = flow();
    UUID issuerReport = UUID.randomUUID();
    jdbc.update(
        "INSERT INTO broker.performance_reports(id,external_project_id,period_start,period_end,review_status,summary,reason,submitted_at) VALUES (?,?,DATE '2026-11-01',DATE '2026-11-30','REJECTED','실적','증빙 부족',now()+interval '1 hour')",
        issuerReport,
        flow.project());
    report(UUID.randomUUID());
    // when
    ResultActions first =
        request("projects/" + flow.project() + "/performance-reports?size=1", flow.project());
    ResultActions second =
        request(
            "projects/" + flow.project() + "/performance-reports?page=1&size=1", flow.project());
    // then
    first
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"items\":[{\"reportId\":\""
                        + issuerReport
                        + "\",\"reviewStatus\":\"REJECTED\",\"reason\":\"증빙 부족\"}],"
                        + "\"page\":0,\"size\":1,\"totalCount\":2}",
                    JsonCompareMode.STRICT));
    second
        .andExpect(jsonPath("$.items[0].reportId").value(flow.report().toString()))
        .andExpect(jsonPath("$.items[0].reviewStatus").value("SUBMITTED"))
        .andExpect(jsonPath("$.totalCount").value(2));
    nullField(second, "$.items[0]", "reason");
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "page=-1",
        "page=01",
        "size=0",
        "size=101",
        "page=1&page=2",
        "page=1073741824&size=2"
      })
  void 실적_보고서_페이지_조건은_CEO_004_규칙이고_프로젝트_불일치를_먼저_확인한다(String query) throws Exception {
    // given
    Flow flow = flow();
    String path = "projects/" + flow.project() + "/performance-reports?" + query;
    // when
    ResultActions foreign = request(path, UUID.randomUUID());
    ResultActions matching = request(path, flow.project());
    // then
    foreign.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("COMMON-004"));
    matching.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("COMMON-001"));
  }

  private record Flow(
      UUID project,
      UUID application,
      UUID offering,
      UUID security,
      UUID contract,
      UUID report,
      UUID round) {
    String path(String template) {
      UUID id =
          template.startsWith("projects/")
              ? project
              : template.startsWith("offerings/")
                  ? offering
                  : template.startsWith("contracts/") ? contract : round;
      return template.replace("%s", id.toString());
    }
  }

  private Flow flow() {
    Chain chain = chain();
    UUID application =
        id("SELECT application_id FROM broker.offerings WHERE id=?", chain.offering());
    UUID contract = contract(application, 0, "PROPOSED");
    UUID report = report(chain.project());
    UUID round =
        round(
            chain.security(),
            report,
            snapshot(chain.security()),
            "PENDING",
            "2026-12-01T00:00:00Z");
    return new Flow(
        chain.project(), application, chain.offering(), chain.security(), contract, report, round);
  }

  private UUID contract(UUID application, int version, String status) {
    return id(
        "INSERT INTO broker.investment_contracts(application_id,version,terms_ref,status) VALUES (?,?,'terms/'||gen_random_uuid(),?) RETURNING id",
        application,
        version,
        status);
  }

  // 테스트 트랜잭션 안의 now()는 모두 같아 생성 시각을 직접 1초 뒤로 둔다.
  private UUID reapply(UUID previous) {
    return id(
        "INSERT INTO broker.issuance_applications(review_id,desired_quantity,desired_unit_price,created_at) SELECT review_id,10000,10000,created_at+interval '1 second' FROM broker.issuance_applications WHERE id=? RETURNING id",
        previous);
  }

  private void openedDaysAgo(UUID offering, int days) {
    jdbc.update(
        "UPDATE broker.offerings SET status='OPEN',opens_at=CAST(? AS timestamptz),closes_at=CAST(? AS timestamptz) WHERE id=?",
        kstMidnight(days).toString(),
        kstMidnight(-30).toString(),
        offering);
  }

  // 한국 날짜 기준 며칠 전 오전 1시에 받은 청약이다. 0이면 오늘이라 끝난 날이 아니다.
  private void subscribeOn(
      UUID offering, UUID account, String quantity, String status, int daysAgo) {
    UUID ack =
        id(
            "INSERT INTO broker.disclosure_acks(account_id,offering_id,disclosure_version) VALUES (?,?,0) RETURNING id",
            account,
            offering);
    Instant received =
        daysAgo == 0 ? Instant.now() : kstMidnight(daysAgo).plus(Duration.ofHours(1));
    jdbc.update(
        "INSERT INTO broker.subscriptions(account_id,offering_id,acknowledgment_id,quantity,required_margin,status,received_at) VALUES (?,?,?,CAST(? AS numeric),0,?,CAST(? AS timestamptz))",
        account,
        offering,
        ack,
        quantity,
        status,
        received.toString());
  }

  private static Instant kstMidnight(int daysAgo) {
    ZoneId seoul = ZoneId.of("Asia/Seoul");
    return LocalDate.now(seoul).minusDays(daysAgo).atStartOfDay(seoul).toInstant();
  }

  private record Chain(UUID project, UUID offering, UUID security) {
    String path(String template) {
      UUID id =
          template.startsWith("projects/")
              ? project
              : template.startsWith("offerings/") ? offering : security;
      return template.replace("%s", id.toString());
    }
  }

  private Chain chain() {
    UUID project = UUID.randomUUID();
    UUID review = review(project, "APPROVED");
    UUID application =
        id(
            "INSERT INTO broker.issuance_applications(review_id,desired_quantity,desired_unit_price) VALUES (?,10000,10000) RETURNING id",
            review);
    UUID offering =
        id(
            "INSERT INTO broker.offerings(application_id,target_quantity,unit_price,subscription_limit,margin_rate_bps,title,disclosure_version) VALUES (?,10000,10000,3000,10000,'테스트 공모',0) RETURNING id",
            application);
    UUID security =
        id(
            "INSERT INTO broker.securities(offering_id,security_code,name,fee_rate_bps) VALUES (?,'T-'||gen_random_uuid(),'테스트 종목',20) RETURNING id",
            offering);
    return new Chain(project, offering, security);
  }

  // PostgreSQL uuid 순서는 바이트 순서라 소문자 16진수 문자열 순서와 같다. Java UUID.compareTo는 부호 있는 비교라 다르다.
  private static UUID smaller(UUID a, UUID b) {
    return a.toString().compareTo(b.toString()) < 0 ? a : b;
  }

  private static UUID bigger(UUID a, UUID b) {
    return smaller(a, b).equals(a) ? b : a;
  }

  private static void nullField(ResultActions result, String path, String field) throws Exception {
    Map<String, Object> node =
        JsonPath.read(
            result.andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8), path);
    assertThat(node).containsKey(field);
    assertThat(node.get(field)).isNull();
  }

  private ResultActions unscoped(String path) throws Exception {
    return mvc.perform(get(BASE + path).header("Authorization", "Bearer " + ISSUER_TOKEN));
  }

  private ResultActions request(String path, UUID project) throws Exception {
    return mvc.perform(
        get(BASE + path)
            .header("Authorization", "Bearer " + ISSUER_TOKEN)
            .header("X-Issuer-Project-Id", project));
  }

  private long staff() {
    return jdbc.queryForObject(
        "INSERT INTO broker.users(login_id,role,status) VALUES ('staff-'||gen_random_uuid(),'STAFF','ACTIVE') RETURNING id",
        Long.class);
  }

  private UUID review(UUID project, String status) {
    return id(
        "INSERT INTO broker.project_reviews(external_project_id,status) VALUES (?,?) RETURNING id",
        project,
        status);
  }

  private void action(UUID review, String type, String reason, String age) {
    jdbc.update(
        "INSERT INTO broker.review_actions(review_id,staff_id,action_type,reason,occurred_at) VALUES (?,?,?,?,now()-CAST(? AS interval))",
        review,
        staff(),
        type,
        reason,
        age);
  }

  private UUID decide(UUID review, String type, String reason, String at) {
    return id(
        "INSERT INTO broker.review_actions(review_id,staff_id,action_type,reason,occurred_at) VALUES (?,?,?,?,CAST(? AS timestamptz)) RETURNING id",
        review,
        staff(),
        type,
        reason,
        at);
  }

  private UUID valuation(UUID review, String value, String outcome, String summary, String at) {
    return id(
        "INSERT INTO broker.valuations(review_id,estimated_value,outcome,summary,evaluated_at) VALUES (?,CAST(? AS numeric),?,?,CAST(? AS timestamptz)) RETURNING id",
        review,
        value,
        outcome,
        summary,
        at);
  }

  private UUID account() {
    UUID investor = id("INSERT INTO broker.investors DEFAULT VALUES RETURNING id");
    UUID institution =
        id(
            "INSERT INTO broker.institutions(institution_code) VALUES ('T-'||gen_random_uuid()) RETURNING id");
    return id(
        "INSERT INTO broker.securities_accounts(investor_id,institution_id) VALUES (?,?) RETURNING id",
        investor,
        institution);
  }

  private void subscribe(UUID offering, UUID account, String quantity, String status) {
    UUID ack =
        id(
            "INSERT INTO broker.disclosure_acks(account_id,offering_id,disclosure_version) VALUES (?,?,0) RETURNING id",
            account,
            offering);
    jdbc.update(
        "INSERT INTO broker.subscriptions(account_id,offering_id,acknowledgment_id,quantity,required_margin,status) VALUES (?,?,?,CAST(? AS numeric),0,?)",
        account,
        offering,
        ack,
        quantity,
        status);
  }

  private UUID report(UUID project) {
    return id(
        "INSERT INTO broker.performance_reports(external_project_id,period_start,period_end,summary,submitted_at) VALUES (?,DATE '2026-10-01',DATE '2026-10-31','실적',now()) RETURNING id",
        project);
  }

  private UUID snapshot(UUID security) {
    return id(
        "INSERT INTO broker.ledger_snapshots(security_id,block_hash,block_number,ledger_version,total_supply) VALUES (?,?,1,1,1000) RETURNING id",
        security,
        "0x" + "b".repeat(64));
  }

  private UUID round(UUID security, UUID report, UUID snapshot, String status, String recordAt) {
    return id(
        "INSERT INTO broker.distribution_rounds(security_id,report_id,snapshot_id,record_at,timezone,distributable_amount,investor_share_bps,status) VALUES (?,?,?,CAST(? AS timestamptz),'Asia/Seoul',1000,10000,?) RETURNING id",
        security,
        report,
        snapshot,
        recordAt,
        status);
  }

  private UUID line(UUID round, UUID account, int amount) {
    return id(
        "INSERT INTO broker.distribution_lines(round_id,account_id,eligible_quantity,payable_amount) VALUES (?,?,1,?) RETURNING id",
        round,
        account,
        amount);
  }

  private void payment(UUID line, int amount, String status) {
    jdbc.update(
        "INSERT INTO broker.distribution_payments(line_id,mock_payment_reference,paid_amount,status) VALUES (?,'mock-'||gen_random_uuid(),?,?)",
        line,
        amount,
        status);
  }

  private UUID id(String sql, Object... args) {
    return jdbc.queryForObject(sql, UUID.class, args);
  }
}
