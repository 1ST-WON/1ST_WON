package com.woncoin.issuer.report;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.issuer.global.client.FakeBroker;
import com.woncoin.issuer.global.support.BrokerIntegrationTestSupport;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

// CEO-007·008은 Issuer DB로 사업을 먼저 확인하고, CEO-012·023은 Broker로 공모·종목의 사업을 확인한 뒤 집계를 부른다.
class IssuerReadIntegrationTest extends BrokerIntegrationTestSupport {

  private static final UUID RESOURCE = UUID.fromString("11111111-2222-3333-4444-555555555555");
  private static final String INTERNAL = "/api/v1/internal/issuer/";
  private static final String MAX_UINT256 =
      "115792089237316195423570985008687907853269984665640564039457584007913129639935";
  private static final String EMPTY = "{\"items\":[],\"page\":0,\"size\":20,\"totalCount\":0}";
  private static final String REVIEWS =
      "{\"items\":[{\"reviewId\":\"aaaaaaaa-0000-4000-8000-000000000001\",\"status\":\"APPROVED\","
          + "\"reason\":\"승인\",\"decidedAt\":\"2026-12-01T00:00:00Z\"},"
          + "{\"reviewId\":\"aaaaaaaa-0000-4000-8000-000000000002\",\"status\":\"RECEIVED\","
          + "\"reason\":null,\"decidedAt\":null}],\"page\":0,\"size\":20,\"totalCount\":2}";
  private static final String VALUATIONS =
      "{\"items\":[{\"valuationId\":\"bbbbbbbb-0000-4000-8000-000000000001\","
          + "\"estimatedValue\":\"9999999999999999999\",\"status\":\"APPROVED\",\"summary\":\"적정\"}],"
          + "\"page\":0,\"size\":20,\"totalCount\":1}";
  private static final String OFFERING =
      "{\"offeringId\":\""
          + RESOURCE
          + "\",\"status\":\"OPEN\",\"unitPrice\":\"10000\",\"targetQuantity\":\"10000\","
          + "\"opensAt\":null,\"closesAt\":null,\"subscribedQuantity\":\"12\",\"enrollmentCount\":2}";
  private static final String DISTRIBUTIONS =
      "{\"items\":[{\"roundId\":\"cccccccc-0000-4000-8000-000000000001\",\"status\":\"PENDING\","
          + "\"recordAt\":\"2026-12-01T00:00:00Z\",\"totalPayableAmount\":\"0\",\"paidAmount\":\"0\","
          + "\"version\":3,\"payoutRequestId\":null}],\"page\":0,\"size\":20,\"totalCount\":1}";

  @Autowired private MockMvc mockMvc;
  @Autowired private JwtTokenProvider jwtTokenProvider;

  @ParameterizedTest
  @ValueSource(
      strings = {
        "projects/%s/reviews",
        "projects/%s/valuations",
        "offerings/%s",
        "securities/%s/distributions"
      })
  void 비활성_사용자면_403_AUTH_002이고_Broker를_부르지_않는다(String path) throws Exception {
    // given
    long userId = createUser("ceo01", "INACTIVE");
    // when
    ResultActions result = request(userId, "/api/v1/" + path.formatted(RESOURCE));
    // then
    expectProblem(result, 403, "AUTH-002");
    assertThat(BROKER.requests()).isEmpty();
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "projects/%s/reviews",
        "projects/%s/valuations",
        "offerings/%s",
        "securities/%s/distributions"
      })
  void 토큰의_사용자가_DB에_없으면_401_AUTH_004이고_Broker를_부르지_않는다(String path) throws Exception {
    // given
    long missingUserId = 999L;
    // when
    ResultActions result = request(missingUserId, "/api/v1/" + path.formatted(RESOURCE));
    // then
    expectProblem(result, 401, "AUTH-004");
    assertThat(BROKER.requests()).isEmpty();
  }

  @ParameterizedTest
  @ValueSource(strings = {"reviews", "valuations"})
  void 사업_기준_조회는_멤버면_페이지와_사업_헤더를_넘기고_Broker_목록을_돌려준다(String report) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId));
    String internal = INTERNAL + "projects/" + projectId + "/" + report;
    BROKER.json(internal, report.equals("reviews") ? REVIEWS : VALUATIONS);
    // when
    ResultActions result = request(userId, "/api/v1/projects/" + projectId + "/" + report);
    // then
    result.andExpect(status().isOk()).andExpect(jsonPath("$.page").value(0));
    if (report.equals("reviews")) {
      result
          .andExpect(jsonPath("$.totalCount").value(2))
          .andExpect(jsonPath("$.items[0].reason").value("승인"));
      nullField(result, "$.items[1]", "reason");
      nullField(result, "$.items[1]", "decidedAt");
    } else {
      result
          .andExpect(jsonPath("$.items[0].estimatedValue").value("9999999999999999999"))
          .andExpect(jsonPath("$.items[0].status").value("APPROVED"));
    }
    assertThat(BROKER.requests())
        .extracting(
            FakeBroker.Recorded::path,
            FakeBroker.Recorded::query,
            FakeBroker.Recorded::projectHeader)
        .containsExactly(tuple(internal, "page=0&size=20", projectId.toString()));
  }

  @ParameterizedTest
  @ValueSource(strings = {"reviews", "valuations"})
  void 사업_기준_조회에서_Broker_결과가_0건이면_200_빈_목록이다(String report) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId));
    BROKER.json(INTERNAL + "projects/" + projectId + "/" + report, EMPTY);
    // when
    ResultActions result = request(userId, "/api/v1/projects/" + projectId + "/" + report);
    // then
    result
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items").isEmpty())
        .andExpect(jsonPath("$.totalCount").value(0));
  }

  @ParameterizedTest
  @ValueSource(strings = {"reviews", "valuations"})
  void 다른_기업의_사업이나_없는_사업이면_404_COMMON_004이고_Broker를_부르지_않는다(String report) throws Exception {
    // given
    long owner = createUser("ceo01", "ACTIVE");
    long stranger = createUser("ceo02", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", owner));
    // when
    ResultActions others = request(stranger, "/api/v1/projects/" + projectId + "/" + report);
    ResultActions missing = request(owner, "/api/v1/projects/" + UUID.randomUUID() + "/" + report);
    // then
    expectProblem(others, 404, "COMMON-004");
    expectProblem(missing, 404, "COMMON-004");
    assertThat(BROKER.requests()).isEmpty();
  }

  @Test
  void 공모_조회는_Broker_프로젝트_확인_뒤_청약_집계를_돌려준다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId));
    BROKER.json(INTERNAL + "offerings/" + RESOURCE + "/project", project(projectId));
    BROKER.json(INTERNAL + "offerings/" + RESOURCE + "/subscription-summary", OFFERING);
    // when
    ResultActions result = request(userId, "/api/v1/offerings/" + RESOURCE);
    // then
    result
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.offeringId").value(RESOURCE.toString()))
        .andExpect(jsonPath("$.unitPrice").value("10000"))
        .andExpect(jsonPath("$.subscribedQuantity").value("12"))
        .andExpect(jsonPath("$.enrollmentCount").value(2));
    nullField(result, "$", "opensAt");
    nullField(result, "$", "closesAt");
    assertThat(BROKER.requests())
        .extracting(FakeBroker.Recorded::path, FakeBroker.Recorded::projectHeader)
        .containsExactly(
            tuple(INTERNAL + "offerings/" + RESOURCE + "/project", null),
            tuple(
                INTERNAL + "offerings/" + RESOURCE + "/subscription-summary",
                projectId.toString()));
  }

  @Test
  void 분배_조회는_Broker_프로젝트_확인_뒤_페이지를_넘겨_회차_목록을_돌려준다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId));
    BROKER.json(INTERNAL + "securities/" + RESOURCE + "/project", project(projectId));
    BROKER.json(INTERNAL + "securities/" + RESOURCE + "/distributions", DISTRIBUTIONS);
    // when
    ResultActions result =
        request(userId, "/api/v1/securities/" + RESOURCE + "/distributions?page=2&size=5");
    // then
    result
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].totalPayableAmount").value("0"))
        .andExpect(jsonPath("$.items[0].version").value(3));
    nullField(result, "$.items[0]", "payoutRequestId");
    assertThat(BROKER.requests())
        .extracting(
            FakeBroker.Recorded::path,
            FakeBroker.Recorded::query,
            FakeBroker.Recorded::projectHeader)
        .containsExactly(
            tuple(INTERNAL + "securities/" + RESOURCE + "/project", null, null),
            tuple(
                INTERNAL + "securities/" + RESOURCE + "/distributions",
                "page=2&size=5",
                projectId.toString()));
  }

  @ParameterizedTest
  @ValueSource(strings = {"offerings/%s", "securities/%s/distributions"})
  void 다른_기업의_공모_종목이면_404_COMMON_004이고_집계를_요청하지_않는다(String path) throws Exception {
    // given
    long owner = createUser("ceo01", "ACTIVE");
    long stranger = createUser("ceo02", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", owner));
    BROKER.json(projectPath(path), project(projectId));
    // when
    ResultActions result = request(stranger, "/api/v1/" + path.formatted(RESOURCE));
    // then
    expectProblem(result, 404, "COMMON-004");
    assertThat(BROKER.requests())
        .extracting(FakeBroker.Recorded::path)
        .containsExactly(projectPath(path));
  }

  @ParameterizedTest
  @ValueSource(strings = {"offerings/%s", "securities/%s/distributions"})
  void Broker가_공모_종목을_모르면_404_COMMON_004다(String path) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    BROKER.reply(projectPath(path), 404, "application/problem+json", "{}");
    // when
    ResultActions result = request(userId, "/api/v1/" + path.formatted(RESOURCE));
    // then
    expectProblem(result, 404, "COMMON-004");
    assertThat(BROKER.requests())
        .extracting(FakeBroker.Recorded::path)
        .containsExactly(projectPath(path));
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
        "page=1&page=2",
        "size=1&size=2",
        "page=21474837&size=100",
        "page=1073741824&size=2"
      })
  void 페이지_조건이_CEO_004_규칙에_맞지_않으면_400_COMMON_001이고_Broker를_부르지_않는다(String query) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId));
    // when
    ResultActions reviews = request(userId, "/api/v1/projects/" + projectId + "/reviews?" + query);
    ResultActions valuations =
        request(userId, "/api/v1/projects/" + projectId + "/valuations?" + query);
    ResultActions distributions =
        request(userId, "/api/v1/securities/" + RESOURCE + "/distributions?" + query);
    // then
    expectProblem(reviews, 400, "COMMON-001");
    expectProblem(valuations, 400, "COMMON-001");
    expectProblem(distributions, 400, "COMMON-001");
    assertThat(BROKER.requests()).isEmpty();
  }

  @Test
  void 빈_페이지_값은_기본값이고_같은_이름의_헤더는_무시한다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId));
    String internal = INTERNAL + "projects/" + projectId + "/reviews";
    BROKER.json(internal, EMPTY);
    // when
    ResultActions result =
        mockMvc.perform(
            get("/api/v1/projects/" + projectId + "/reviews?page=&size=")
                .header("page", "3")
                .header("size", "abc")
                .header(HttpHeaders.AUTHORIZATION, bearer(userId)));
    // then
    result.andExpect(status().isOk());
    assertThat(BROKER.requests())
        .extracting(FakeBroker.Recorded::query)
        .containsExactly("page=0&size=20");
  }

  @Test
  void 쿼리_없이_같은_이름의_헤더만_보내도_페이지에_쓰지_않는다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId));
    BROKER.json(INTERNAL + "projects/" + projectId + "/valuations", EMPTY);
    // when
    ResultActions result =
        mockMvc.perform(
            get("/api/v1/projects/" + projectId + "/valuations")
                .header("page", "3")
                .header("size", "7")
                .header(HttpHeaders.AUTHORIZATION, bearer(userId)));
    // then
    result.andExpect(status().isOk());
    assertThat(BROKER.requests())
        .extracting(FakeBroker.Recorded::query)
        .containsExactly("page=0&size=20");
  }

  @ParameterizedTest
  @ValueSource(strings = {"!page=5&!size=7", "_page=5&_size=7", "!page=5&_page=x"})
  void 접두사가_붙은_파라미터로_페이지가_바뀌지_않는다(String query) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId));
    BROKER.json(INTERNAL + "projects/" + projectId + "/reviews", EMPTY);
    // when
    ResultActions result = request(userId, "/api/v1/projects/" + projectId + "/reviews?" + query);
    // then
    result.andExpect(status().isOk());
    assertThat(BROKER.requests())
        .extracting(FakeBroker.Recorded::query)
        .containsExactly("page=0&size=20");
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "projects/%s/reviews",
        "projects/%s/valuations",
        "offerings/%s",
        "securities/%s/distributions",
        "offerings/%s/allocation-results",
        "securities/%s/issuance-results",
        "securities/%s/funding-settlements",
        "securities/%s/overview",
        "securities/%s/rights-summary",
        "securities/%s/rights-events",
        "securities/%s/trading-summary",
        "securities/%s/closeout"
      })
  void 경로_ID가_표준_UUID_형식이_아니면_400_COMMON_001이고_Broker를_부르지_않는다(String path) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    // when
    ResultActions unparsable = request(userId, "/api/v1/" + path.formatted("not-a-uuid"));
    ResultActions shortGroups = request(userId, "/api/v1/" + path.formatted("1-1-1-1-1"));
    // then
    expectProblem(unparsable, 400, "COMMON-001");
    expectProblem(shortGroups, 400, "COMMON-001");
    assertThat(BROKER.requests()).isEmpty();
  }

  @Test
  void 공모_조회는_Broker의_78자리_수량을_그대로_문자열로_준다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId));
    BROKER.json(INTERNAL + "offerings/" + RESOURCE + "/project", project(projectId));
    BROKER.json(
        INTERNAL + "offerings/" + RESOURCE + "/subscription-summary",
        OFFERING
            .replace("\"targetQuantity\":\"10000\"", "\"targetQuantity\":\"" + MAX_UINT256 + "\"")
            .replace(
                "\"subscribedQuantity\":\"12\"", "\"subscribedQuantity\":\"" + MAX_UINT256 + "\""));
    // when
    ResultActions result = request(userId, "/api/v1/offerings/" + RESOURCE);
    // then
    result
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.targetQuantity").isString())
        .andExpect(jsonPath("$.targetQuantity").value(MAX_UINT256))
        .andExpect(jsonPath("$.subscribedQuantity").isString())
        .andExpect(jsonPath("$.subscribedQuantity").value(MAX_UINT256));
  }

  @Test
  void 최대_경계의_페이지_조건은_받는다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId));
    BROKER.json(
        INTERNAL + "projects/" + projectId + "/valuations",
        "{\"items\":[],\"page\":2147483647,\"size\":1,\"totalCount\":0}");
    // when
    ResultActions result =
        request(userId, "/api/v1/projects/" + projectId + "/valuations?page=2147483647&size=1");
    // then
    result
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.page").value(2147483647))
        .andExpect(jsonPath("$.size").value(1));
    assertThat(BROKER.requests())
        .extracting(FakeBroker.Recorded::query)
        .containsExactly("page=2147483647&size=1");
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "{\"items\":[{\"valuationId\":\"bbbbbbbb-0000-4000-8000-000000000001\",\"estimatedValue\":null,"
            + "\"status\":\"APPROVED\",\"summary\":\"적정\"}],\"page\":0,\"size\":20,\"totalCount\":1}",
        "{\"items\":[null],\"page\":0,\"size\":20,\"totalCount\":1}",
        "{\"page\":0,\"size\":20,\"totalCount\":0}",
        "{\"items\":[],\"page\":0,\"size\":20}"
      })
  void Broker_목록_응답에_필수_값이_없으면_500_COMMON_999다(String body) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId));
    BROKER.json(INTERNAL + "projects/" + projectId + "/valuations", body);
    // when
    ResultActions result = request(userId, "/api/v1/projects/" + projectId + "/valuations");
    // then
    expectProblem(result, 500, "COMMON-999");
  }

  @Test
  void Broker_공모_응답에_청약_집계가_없으면_500_COMMON_999다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId));
    BROKER.json(INTERNAL + "offerings/" + RESOURCE + "/project", project(projectId));
    BROKER.json(
        INTERNAL + "offerings/" + RESOURCE + "/subscription-summary",
        OFFERING.replace("\"subscribedQuantity\":\"12\"", "\"subscribedQuantity\":null"));
    // when
    ResultActions result = request(userId, "/api/v1/offerings/" + RESOURCE);
    // then
    expectProblem(result, 500, "COMMON-999");
  }

  @Test
  void Broker가_일시_장애면_503_COMMON_009다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId));
    BROKER.reply(INTERNAL + "projects/" + projectId + "/reviews", 503, null, "");
    // when
    ResultActions result = request(userId, "/api/v1/projects/" + projectId + "/reviews");
    // then
    expectProblem(result, 503, "COMMON-009");
  }

  private static void nullField(ResultActions result, String path, String field) throws Exception {
    Map<String, Object> node =
        JsonPath.read(
            result.andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8), path);
    assertThat(node).containsKey(field);
    assertThat(node.get(field)).isNull();
  }

  private static String projectPath(String path) {
    return INTERNAL + path.substring(0, path.indexOf('/')) + "/" + RESOURCE + "/project";
  }

  private static String project(UUID projectId) {
    return "{\"projectId\":\"" + projectId + "\"}";
  }

  private String bearer(long userId) {
    return "Bearer " + jwtTokenProvider.issue(userId, "USER").value();
  }

  private ResultActions request(long userId, String uri) throws Exception {
    return mockMvc.perform(get(uri).header(HttpHeaders.AUTHORIZATION, bearer(userId)));
  }

  private long createUser(String loginId, String status) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.users (login_id, role, status) VALUES (?, 'USER', ?) RETURNING id",
        Long.class,
        loginId,
        status);
  }

  private UUID createCompany(String businessNumber, long ownerId) {
    UUID companyId =
        ADMIN_JDBC.queryForObject(
            "INSERT INTO issuer.companies (business_number, name, status)"
                + " VALUES (?, '원코인', 'APPROVED') RETURNING id",
            UUID.class,
            businessNumber);
    ADMIN_JDBC.update(
        "INSERT INTO issuer.company_members (company_id, user_id, role) VALUES (?, ?, 'OWNER')",
        companyId,
        ownerId);
    return companyId;
  }

  private UUID createProject(UUID companyId) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.projects"
            + " (company_id, name, summary, funding_purpose, business_cost, status)"
            + " VALUES (?, 'WattON Biz', '요약', '외주 생산', 1000, 'APPROVED') RETURNING id",
        UUID.class,
        companyId);
  }
}
