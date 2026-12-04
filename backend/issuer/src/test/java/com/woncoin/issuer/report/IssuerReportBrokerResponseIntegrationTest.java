package com.woncoin.issuer.report;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.issuer.global.client.BrokerClientProperties;
import com.woncoin.issuer.global.support.BrokerIntegrationTestSupport;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

// 실제 HTTP 응답이 공개 API의 상태 코드와 Problem 본문으로 바뀌는지 끝까지 확인한다.
@ExtendWith(OutputCaptureExtension.class)
class IssuerReportBrokerResponseIntegrationTest extends BrokerIntegrationTestSupport {

  private static final UUID SECURITY = UUID.fromString("11111111-2222-3333-4444-555555555555");
  private static final String PROJECT_PATH =
      "/api/v1/internal/issuer/securities/" + SECURITY + "/project";
  private static final String ISSUANCE_PATH =
      "/api/v1/internal/issuer/securities/" + SECURITY + "/issuance-results";
  private static final String ISSUANCE_JSON =
      "{\"issuanceStatus\":\"COMPLETED\",\"issuedQuantity\":\"10000\","
          + "\"reconciledAt\":\"2026-12-01T00:00:00Z\"}";

  @Autowired private MockMvc mockMvc;
  @Autowired private JwtTokenProvider jwtTokenProvider;
  @Autowired private BrokerClientProperties brokerClientProperties;

  @Test
  void 멤버면_Broker_응답을_그대로_200으로_돌려준다() throws Exception {
    // given
    long userId = memberOfProjectReturnedByBroker();
    BROKER.json(ISSUANCE_PATH, ISSUANCE_JSON);

    // when
    ResultActions result = request(userId);

    // then
    result
        .andExpect(status().isOk())
        .andExpect(content().json(ISSUANCE_JSON, JsonCompareMode.STRICT));
  }

  @Test
  void Broker_프로젝트_확인이_404면_404_COMMON_004다() throws Exception {
    // given
    long userId = createUser("ceo01");
    BROKER.reply(PROJECT_PATH, 404, "application/problem+json", "{}");

    // when
    ResultActions result = request(userId);

    // then
    expectProblem(result, 404, "COMMON-004");
  }

  @Test
  void Broker가_503이면_503_COMMON_009다() throws Exception {
    // given
    long userId = memberOfProjectReturnedByBroker();
    BROKER.reply(ISSUANCE_PATH, 503, "application/problem+json", "{}");

    // when
    ResultActions result = request(userId);

    // then
    expectProblem(result, 503, "COMMON-009");
  }

  @Test
  void Broker가_서비스_토큰을_거절하면_500_COMMON_999이고_로그에_토큰이_없다(CapturedOutput output) throws Exception {
    // given
    long userId = createUser("ceo01");
    BROKER.reply(PROJECT_PATH, 401, "application/problem+json", "{\"code\":\"AUTH-004\"}");

    // when
    ResultActions result = request(userId);

    // then
    expectProblem(result, 500, "COMMON-999");
    assertThat(output).doesNotContain(SERVICE_TOKEN);
  }

  @Test
  void Broker_응답이_제한_시간을_넘기면_503_COMMON_009다() throws Exception {
    // given
    long userId = memberOfProjectReturnedByBroker();
    BROKER.delayed(ISSUANCE_PATH, Duration.ofSeconds(3), ISSUANCE_JSON);

    // when
    long started = System.nanoTime();
    ResultActions result = request(userId);
    Duration elapsed = Duration.ofNanos(System.nanoTime() - started);

    // then
    expectProblem(result, 503, "COMMON-009");
    assertThat(elapsed).isLessThan(Duration.ofSeconds(2));
  }

  @Test
  void Broker_응답에_필수_필드가_없으면_500_COMMON_999다() throws Exception {
    // given
    long userId = memberOfProjectReturnedByBroker();
    BROKER.json(ISSUANCE_PATH, "{\"issuanceStatus\":\"COMPLETED\"}");

    // when
    ResultActions result = request(userId);

    // then
    expectProblem(result, 500, "COMMON-999");
  }

  @Test
  void 환경_변수의_제한_시간이_기본값_대신_설정에_들어간다() {
    // given
    BrokerClientProperties properties = brokerClientProperties;

    // when
    Duration connect = properties.connectTimeout();
    Duration read = properties.readTimeout();

    // then
    assertThat(connect).isEqualTo(Duration.ofMillis(1500));
    assertThat(read).isEqualTo(Duration.ofMillis(300));
  }

  @Test
  void Broker가_대상을_모를_때와_Issuer에_사업이_없을_때와_다른_기업_사업일_때_404_본문이_같다() throws Exception {
    // given
    long userId = createUser("ceo01");
    long otherOwner = createUser("ceo02");
    UUID otherProject = createProjectOf(otherOwner, "1234567891");

    // when
    BROKER.reply(PROJECT_PATH, 404, "application/problem+json", "{}");
    String brokerUnknown = body(request(userId));
    BROKER.json(PROJECT_PATH, "{\"projectId\":\"" + UUID.randomUUID() + "\"}");
    String issuerUnknown = body(request(userId));
    BROKER.json(PROJECT_PATH, "{\"projectId\":\"" + otherProject + "\"}");
    String notMember = body(request(userId));

    // then
    assertThat(brokerUnknown).contains("\"code\":\"COMMON-004\"");
    assertThat(withoutInstance(issuerUnknown)).isEqualTo(withoutInstance(brokerUnknown));
    assertThat(withoutInstance(notMember)).isEqualTo(withoutInstance(brokerUnknown));
  }

  private long memberOfProjectReturnedByBroker() {
    long userId = createUser("ceo01");
    UUID projectId = createProjectOf(userId, "1234567890");
    BROKER.json(PROJECT_PATH, "{\"projectId\":\"" + projectId + "\"}");
    return userId;
  }

  private UUID createProjectOf(long ownerId, String businessNumber) {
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
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.projects"
            + " (company_id, name, summary, funding_purpose, business_cost, status)"
            + " VALUES (?, 'WattON Biz', '요약', '외주 생산', 1000, 'APPROVED') RETURNING id",
        UUID.class,
        companyId);
  }

  private static String body(ResultActions result) throws Exception {
    return result.andReturn().getResponse().getContentAsString();
  }

  private static String withoutInstance(String problem) {
    return problem.replaceAll("\"instance\":\"[^\"]*\",?", "");
  }

  private long createUser(String loginId) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.users (login_id, role, status) VALUES (?, 'USER', 'ACTIVE')"
            + " RETURNING id",
        Long.class,
        loginId);
  }

  private ResultActions request(long userId) throws Exception {
    return mockMvc.perform(
        get("/api/v1/securities/" + SECURITY + "/issuance-results")
            .header(
                HttpHeaders.AUTHORIZATION,
                "Bearer " + jwtTokenProvider.issue(userId, "USER").value()));
  }
}
