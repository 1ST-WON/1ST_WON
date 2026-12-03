package com.woncoin.issuer.auth;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.issuer.global.security.TestTokens;
import com.woncoin.issuer.global.support.IntegrationTestSupport;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

class AuthMeIntegrationTest extends IntegrationTestSupport {

  private static final String AUTH_URL = "/api/v1/issuer/auth";
  private static final String ME_URL = AUTH_URL + "/me";

  @Autowired private MockMvc mockMvc;
  @Autowired private JdbcTemplate issuerJdbc;
  @Autowired private JwtTokenProvider jwtTokenProvider;

  @Test
  void 로그인_토큰으로_두_번_조회하면_모두_200이고_같은_사용자_정보를_돌려준다() throws Exception {
    // given
    register("ceo01");
    register("ceo02");
    String token = login("ceo02");

    // when
    ResultActions first = me(token);
    ResultActions second = me(token);

    // then
    String expected = "{\"userId\":\"2\",\"role\":\"USER\",\"status\":\"ACTIVE\"}";
    first.andExpect(status().isOk()).andExpect(content().json(expected, JsonCompareMode.STRICT));
    second.andExpect(status().isOk()).andExpect(content().json(expected, JsonCompareMode.STRICT));
  }

  @Test
  void 로그인_후_DB에서_비활성화된_사용자는_403_AUTH_002다() throws Exception {
    // given
    register("ceo01");
    register("ceo02");
    String token = login("ceo02");
    issuerJdbc.update("UPDATE issuer.users SET status = 'INACTIVE' WHERE login_id = ?", "ceo02");

    // when
    ResultActions result = me(token);

    // then
    expectProblem(result, 403, "AUTH-002");
  }

  @Test
  void 토큰의_sub에_해당하는_사용자가_없으면_401_AUTH_004다() throws Exception {
    // given
    register("ceo01");
    String token = jwtTokenProvider.issue(999999L, "USER").value();

    // when
    ResultActions result = me(token);

    // then
    expectUnauthorized(result, "AUTH-004");
  }

  @Test
  void 토큰이_없으면_401_AUTH_003이다() throws Exception {
    // given
    String url = ME_URL;

    // when
    ResultActions result = mockMvc.perform(get(url));

    // then
    expectUnauthorized(result, "AUTH-003");
  }

  @ParameterizedTest
  @MethodSource("invalidTokens")
  void 잘못된_토큰이면_401_AUTH_004다(String token) throws Exception {
    // given
    String invalidToken = token;

    // when
    ResultActions result = me(invalidToken);

    // then
    expectUnauthorized(result, "AUTH-004");
  }

  static Stream<String> invalidTokens() {
    Date expiresAt = Date.from(Instant.now().plus(Duration.ofHours(1)));
    return Stream.of(
        "forged.token.value",
        TestTokens.hs256(
            TestTokens.validClaims().expirationTime(expiresAt).build(), TestTokens.OTHER_SECRET),
        TestTokens.hs256(
            TestTokens.validClaims().audience("broker").expirationTime(expiresAt).build(),
            TestTokens.SECRET),
        TestTokens.hs256(
            TestTokens.validClaims().subject("invalid").expirationTime(expiresAt).build(),
            TestTokens.SECRET));
  }

  @Test
  void 만료된_토큰이면_401_AUTH_005다() throws Exception {
    // given
    String token = TestTokens.expiredBy(Duration.ofHours(2));

    // when
    ResultActions result = me(token);

    // then
    expectUnauthorized(result, "AUTH-005");
  }

  private void register(String loginId) throws Exception {
    mockMvc
        .perform(
            post(AUTH_URL + "/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body(loginId)))
        .andExpect(status().isCreated());
  }

  private String login(String loginId) throws Exception {
    String response =
        mockMvc
            .perform(
                post(AUTH_URL + "/login")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(body(loginId)))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();
    return JsonPath.read(response, "$.accessToken");
  }

  private static String body(String loginId) {
    return "{\"loginId\":\"%s\",\"password\":\"password1\"}".formatted(loginId);
  }

  private ResultActions me(String token) throws Exception {
    return mockMvc.perform(get(ME_URL).header(HttpHeaders.AUTHORIZATION, "Bearer " + token));
  }

  private static void expectUnauthorized(ResultActions result, String code) throws Exception {
    expectProblem(result, 401, code)
        .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"));
  }
}
