package com.woncoin.mts.auth;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.mts.global.security.TestTokens;
import com.woncoin.mts.global.support.IntegrationTestSupport;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

class CurrentUserIntegrationTest extends IntegrationTestSupport {

  private static final String URL = "/api/v1/auth/me";

  @Autowired private MockMvc mockMvc;
  @Autowired private JwtTokenProvider tokens;

  @Test
  void 활성_계정은_JWT_본인의_문자열_ID와_역할_상태만_반환한다() throws Exception {
    // given
    saveUser("other", "ACTIVE");
    long userId = saveUser("current", "ACTIVE");
    String token = tokens.issue(userId, "INVESTOR").value();

    // when
    var response =
        mockMvc.perform(
            get(URL).header(HttpHeaders.AUTHORIZATION, "Bearer " + token).param("userId", "1"));

    // then
    response
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    """
                    {"userId":"%d","role":"INVESTOR","status":"ACTIVE"}
                    """
                        .formatted(userId),
                    org.springframework.test.json.JsonCompareMode.STRICT));
  }

  @ParameterizedTest
  @ValueSource(strings = {"INACTIVE", "SUSPENDED"})
  void 활성_상태가_아닌_계정은_403이다(String accountStatus) throws Exception {
    // given
    long userId = saveUser("current", accountStatus);

    // when
    var response = me(tokens.issue(userId, "INVESTOR").value());

    // then
    expectProblem(response, 403, "AUTH-002");
  }

  @Test
  void 토큰의_사용자가_없으면_401이다() throws Exception {
    // given
    String token = tokens.issue(42L, "INVESTOR").value();

    // when
    var response = me(token);

    // then
    expectProblem(response, 401, "AUTH-004");
  }

  @Test
  void 토큰이_없으면_401이다() throws Exception {
    expectProblem(mockMvc.perform(get(URL)), 401, "AUTH-003");
  }

  @Test
  void 만료된_토큰은_401이다() throws Exception {
    expectProblem(me(TestTokens.expiredBy(Duration.ofHours(1))), 401, "AUTH-005");
  }

  @ParameterizedTest
  @ValueSource(strings = {"broker", "issuer"})
  void 다른_서비스_토큰은_401이다(String audience) throws Exception {
    expectProblem(me(token(audience, TestTokens.SECRET)), 401, "AUTH-004");
  }

  @Test
  void 잘못된_서명의_토큰은_401이다() throws Exception {
    expectProblem(me(token("mts", TestTokens.OTHER_SECRET)), 401, "AUTH-004");
  }

  private ResultActions me(String token) throws Exception {
    return mockMvc.perform(get(URL).header(HttpHeaders.AUTHORIZATION, "Bearer " + token));
  }

  private static long saveUser(String login, String status) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO mts.users(login_id, role, status) VALUES (?, 'INVESTOR', ?) RETURNING id",
        Long.class,
        login,
        status);
  }

  private static String token(String audience, String secret) {
    Instant now = Instant.now();
    return TestTokens.hs256(
        TestTokens.validClaims()
            .audience(audience)
            .issueTime(Date.from(now))
            .expirationTime(Date.from(now.plus(Duration.ofHours(1))))
            .build(),
        secret);
  }
}
