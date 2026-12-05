package com.woncoin.mts.global.security;

import static org.hamcrest.Matchers.matchesPattern;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.common.logging.RequestIdFilter;
import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.mts.global.support.IntegrationTestSupport;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;

class ActuatorSecurityIntegrationTest extends IntegrationTestSupport {

  @Autowired private MockMvc mockMvc;
  @Autowired private JwtTokenProvider tokens;

  @ParameterizedTest
  @ValueSource(
      strings = {"/actuator/health", "/actuator/health/readiness", "/actuator/health/liveness"})
  void 헬스_체크는_토큰_없이_200이고_상세를_보여_주지_않는다(String path) throws Exception {
    // given
    var request = get(path);

    // when
    var response = mockMvc.perform(request);

    // then
    response
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("UP"))
        .andExpect(jsonPath("$.components").doesNotExist());
  }

  @Test
  void 헬스_체크는_위조_토큰이_붙어도_200이다() throws Exception {
    // given
    var request =
        get("/actuator/health").header(HttpHeaders.AUTHORIZATION, "Bearer forged.token.value");

    // when
    var response = mockMvc.perform(request);

    // then
    response.andExpect(status().isOk());
  }

  @ParameterizedTest
  @ValueSource(strings = {"/actuator/env", "/actuator/beans", "/actuator/heapdump"})
  void 다른_actuator_경로는_토큰이_없으면_401이고_요청_ID를_돌려준다(String path) throws Exception {
    // given
    var request = get(path);

    // when
    var response = mockMvc.perform(request);

    // then
    response
        .andExpect(status().isUnauthorized())
        .andExpect(header().string(RequestIdFilter.HEADER, matchesPattern("[0-9a-f-]{36}")));
  }

  @ParameterizedTest
  @ValueSource(strings = {"/actuator/env", "/actuator/beans", "/actuator/heapdump"})
  void 다른_actuator_경로는_정상_토큰이어도_403이다(String path) throws Exception {
    // given
    var request =
        get(path)
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokens.issue(1L, "INVESTOR").value());

    // when
    var response = mockMvc.perform(request);

    // then
    response.andExpect(status().isForbidden());
  }

  @Test
  void 받은_요청_ID를_응답_헤더로_돌려준다() throws Exception {
    // given
    var request = get("/actuator/health").header(RequestIdFilter.HEADER, "alb-check-1");

    // when
    var response = mockMvc.perform(request);

    // then
    response.andExpect(header().string(RequestIdFilter.HEADER, "alb-check-1"));
  }
}
