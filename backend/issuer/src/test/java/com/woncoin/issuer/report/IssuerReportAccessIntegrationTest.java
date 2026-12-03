package com.woncoin.issuer.report;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.issuer.global.client.FakeBroker;
import com.woncoin.issuer.global.support.BrokerIntegrationTestSupport;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

// Broker 호출 여부는 가짜 Broker가 실제로 받은 HTTP 요청으로 확인한다.
class IssuerReportAccessIntegrationTest extends BrokerIntegrationTestSupport {

  private static final UUID RESOURCE = UUID.fromString("11111111-2222-3333-4444-555555555555");
  private static final String INTERNAL = "/api/v1/internal/issuer/";
  private static final Map<String, String> SAMPLES =
      Map.of(
          "allocation-results",
          "{\"status\":\"ALLOCATED\",\"allocatedTotal\":\"100\",\"validPaidQuantity\":\"100\","
              + "\"failureReason\":null}",
          "issuance-results",
          "{\"issuanceStatus\":\"COMPLETED\",\"issuedQuantity\":\"100\","
              + "\"reconciledAt\":\"2026-12-01T00:00:00Z\"}",
          "funding-settlements",
          "{\"raisedAmount\":\"1000\",\"feeAmount\":\"10\",\"payableAmount\":\"990\","
              + "\"paidAmount\":\"0\",\"status\":\"PENDING\"}",
          "overview",
          "{\"securityId\":\""
              + RESOURCE
              + "\",\"lifecycleStatus\":\"ISSUED\","
              + "\"outstandingQuantity\":\"100\",\"holderCount\":3,\"confirmedAt\":null}",
          "rights-summary",
          "{\"securityId\":\""
              + RESOURCE
              + "\",\"lifecycleStatus\":\"ISSUED\","
              + "\"outstandingQuantity\":\"100\",\"holderCount\":3,\"confirmedAt\":null}",
          "rights-events",
          "{\"items\":[],\"page\":0,\"size\":20,\"totalCount\":0}",
          "trading-summary",
          "{\"tradeCount\":0,\"tradedQuantity\":\"0\",\"confirmedQuantity\":\"0\"}",
          "closeout",
          "{\"status\":\"PENDING\",\"outstandingQuantity\":\"100\",\"extinguishedQuantity\":\"0\","
              + "\"reconciledAt\":null}");

  @Autowired private MockMvc mockMvc;
  @Autowired private JwtTokenProvider jwtTokenProvider;

  @ParameterizedTest
  @ValueSource(
      strings = {
        "offerings/%s/allocation-results",
        "securities/%s/issuance-results",
        "securities/%s/funding-settlements",
        "securities/%s/overview",
        "securities/%s/rights-summary",
        "securities/%s/rights-events",
        "securities/%s/trading-summary",
        "securities/%s/closeout"
      })
  void 비활성_사용자면_403_AUTH_002이고_Broker를_부르지_않는다(String path) throws Exception {
    // given
    long userId = createUser("ceo01", "INACTIVE");

    // when
    ResultActions result = request(userId, path);

    // then
    expectProblem(result, 403, "AUTH-002");
    assertThat(BROKER.requests()).isEmpty();
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "offerings/%s/allocation-results",
        "securities/%s/issuance-results",
        "securities/%s/funding-settlements",
        "securities/%s/overview",
        "securities/%s/rights-summary",
        "securities/%s/rights-events",
        "securities/%s/trading-summary",
        "securities/%s/closeout"
      })
  void 토큰의_사용자가_DB에_없으면_401_AUTH_004이고_Broker를_부르지_않는다(String path) throws Exception {
    // given
    long missingUserId = 999L;

    // when
    ResultActions result = request(missingUserId, path);

    // then
    expectProblem(result, 401, "AUTH-004");
    assertThat(BROKER.requests()).isEmpty();
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "offerings/%s/allocation-results",
        "securities/%s/issuance-results",
        "securities/%s/funding-settlements",
        "securities/%s/overview",
        "securities/%s/rights-summary",
        "securities/%s/rights-events",
        "securities/%s/trading-summary",
        "securities/%s/closeout"
      })
  void 멤버면_Broker_프로젝트_확인_뒤_집계를_200으로_돌려준다(String path) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId));
    BROKER.json(projectPath(path), "{\"projectId\":\"" + projectId + "\"}");
    BROKER.json(INTERNAL + path.formatted(RESOURCE), SAMPLES.get(report(path)));

    // when
    ResultActions result = request(userId, path);

    // then
    result.andExpect(status().isOk());
    assertThat(BROKER.requests())
        .extracting(FakeBroker.Recorded::path, FakeBroker.Recorded::projectHeader)
        .containsExactly(
            tuple(projectPath(path), null),
            tuple(INTERNAL + path.formatted(RESOURCE), projectId.toString()));
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "offerings/%s/allocation-results",
        "securities/%s/issuance-results",
        "securities/%s/funding-settlements",
        "securities/%s/overview",
        "securities/%s/rights-summary",
        "securities/%s/rights-events",
        "securities/%s/trading-summary",
        "securities/%s/closeout"
      })
  void 다른_기업의_사업이면_404_COMMON_004이고_집계를_요청하지_않는다(String path) throws Exception {
    // given
    long owner = createUser("ceo01", "ACTIVE");
    long stranger = createUser("ceo02", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", owner));
    BROKER.json(projectPath(path), "{\"projectId\":\"" + projectId + "\"}");

    // when
    ResultActions result = request(stranger, path);

    // then
    expectProblem(result, 404, "COMMON-004");
    assertThat(BROKER.requests())
        .extracting(FakeBroker.Recorded::path)
        .containsExactly(projectPath(path));
  }

  @ParameterizedTest
  @ValueSource(strings = {"offerings/%s/allocation-results", "securities/%s/closeout"})
  void Issuer에_없는_사업이면_404_COMMON_004이고_집계를_요청하지_않는다(String path) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    BROKER.json(projectPath(path), "{\"projectId\":\"" + UUID.randomUUID() + "\"}");

    // when
    ResultActions result = request(userId, path);

    // then
    expectProblem(result, 404, "COMMON-004");
    assertThat(BROKER.requests())
        .extracting(FakeBroker.Recorded::path)
        .containsExactly(projectPath(path));
  }

  @ParameterizedTest
  @ValueSource(strings = {"offerings/%s/allocation-results", "securities/%s/closeout"})
  void Broker가_대상을_모르면_404_COMMON_004다(String path) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    BROKER.reply(projectPath(path), 404, "application/problem+json", "{}");

    // when
    ResultActions result = request(userId, path);

    // then
    expectProblem(result, 404, "COMMON-004");
    assertThat(BROKER.requests())
        .extracting(FakeBroker.Recorded::path)
        .containsExactly(projectPath(path));
  }

  private static String projectPath(String path) {
    return INTERNAL + path.substring(0, path.indexOf('/')) + "/" + RESOURCE + "/project";
  }

  private static String report(String path) {
    return path.substring(path.lastIndexOf('/') + 1);
  }

  private ResultActions request(long userId, String path) throws Exception {
    return mockMvc.perform(
        get("/api/v1/" + path.formatted(RESOURCE))
            .header(
                HttpHeaders.AUTHORIZATION,
                "Bearer " + jwtTokenProvider.issue(userId, "USER").value()));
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
