package com.woncoin.issuer.report.controller;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import com.woncoin.issuer.global.client.BrokerClientConfig;
import com.woncoin.issuer.global.client.FakeBroker;
import com.woncoin.issuer.global.security.SecurityTestConfig;
import com.woncoin.issuer.global.security.TestTokens;
import com.woncoin.issuer.report.service.IssuerReportService;
import com.woncoin.issuer.report.service.ReportAccessService;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

// DB 연결 풀이 생기지 않도록 웹 계층만 띄우고, 서비스와 실제 클라이언트로 공개 API 응답 본문까지 확인한다.
@WebMvcTest(
    controllers = IssuerReportController.class,
    properties = "jwt.secret=" + TestTokens.SECRET)
@Import({SecurityTestConfig.class, IssuerReportService.class, BrokerClientConfig.class})
@ExtendWith(OutputCaptureExtension.class)
class IssuerReportInvalidTokenTest {

  private static final String INVALID_TOKEN = "invalid service token 0123456789abcdef";
  private static final FakeBroker BROKER = FakeBroker.start();

  @Autowired private MockMvc mockMvc;

  @MockitoBean private ReportAccessService access;

  @DynamicPropertySource
  static void broker(DynamicPropertyRegistry registry) {
    registry.add("BROKER_API_URL", BROKER::url);
    registry.add("ISSUER_BROKER_SERVICE_TOKEN", () -> INVALID_TOKEN);
  }

  @AfterAll
  static void stop() {
    BROKER.close();
  }

  @Test
  void 서비스_토큰에_공백이_있으면_Broker를_부르지_않고_500이며_응답과_로그에_토큰이_없다(CapturedOutput output) throws Exception {
    // given
    String path = "/api/v1/securities/" + UUID.randomUUID() + "/issuance-results";

    // when
    ResultActions result =
        mockMvc.perform(
            get(path).header(HttpHeaders.AUTHORIZATION, "Bearer " + TestTokens.valid()));

    // then
    expectProblem(result, 500, "COMMON-999");
    assertThat(result.andReturn().getResponse().getContentAsString()).doesNotContain(INVALID_TOKEN);
    assertThat(BROKER.requests()).isEmpty();
    assertThat(output).contains("ERROR").doesNotContain(INVALID_TOKEN);
  }
}
