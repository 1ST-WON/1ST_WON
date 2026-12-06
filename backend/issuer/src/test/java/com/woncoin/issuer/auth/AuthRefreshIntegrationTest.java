package com.woncoin.issuer.auth;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.issuer.global.support.IntegrationTestSupport;
import jakarta.servlet.http.Cookie;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

class AuthRefreshIntegrationTest extends IntegrationTestSupport {

  private static final String AUTH_URL = "/api/v1/issuer/auth";
  private static final String REFRESH_URL = AUTH_URL + "/refresh";
  private static final String COOKIE = "__Secure-issuer_refresh";
  private static final String BROWSER_HEADER = "X-Issuer-Auth";

  @Autowired private MockMvc mockMvc;

  @Test
  void 로그인과_갱신은_HttpOnly_쿠키만_주고_갱신할_때마다_새_토큰으로_바꾸며_DB에는_해시만_남긴다() throws Exception {
    // given
    register("ceo01");
    ResultActions login = login("ceo01");
    Cookie issued = cookieOf(login);

    // when
    ResultActions renewal = refresh(issued);

    // then
    renewal.andExpect(status().isOk());
    Cookie rotated = cookieOf(renewal);
    String setCookie = renewal.andReturn().getResponse().getHeader(HttpHeaders.SET_COOKIE);
    assertThat(setCookie)
        .contains("Path=/api/v1/issuer/auth", "HttpOnly", "Secure", "SameSite=Strict");
    assertThat(rotated.getValue()).isNotEqualTo(issued.getValue());
    assertThat(rotated.getMaxAge())
        .isBetween(1, (int) Duration.ofHours(8).toSeconds())
        .isLessThanOrEqualTo(issued.getMaxAge());
    assertThat(JsonPath.<Map<String, Object>>read(body(renewal), "$"))
        .containsOnlyKeys("accessToken", "expiresAt");
    mockMvc
        .perform(
            get(AUTH_URL + "/me")
                .header(
                    HttpHeaders.AUTHORIZATION,
                    "Bearer " + JsonPath.read(body(renewal), "$.accessToken")))
        .andExpect(status().isOk());
    assertThat(sessions())
        .extracting(row -> row.get("status"))
        .containsExactlyInAnyOrder("ROTATED", "ACTIVE");
    assertThat(sessions())
        .extracting(row -> row.get("token_hash"))
        .doesNotContain(issued.getValue(), rotated.getValue())
        .allSatisfy(hash -> assertThat((String) hash).matches("[0-9a-f]{64}"));
    expectProblem(mockMvc.perform(post(REFRESH_URL).cookie(rotated)), 403, "COMMON-003");
  }

  @Test
  void 이미_쓴_토큰이_다시_오면_그_사용자의_세션을_모두_폐기한다() throws Exception {
    // given
    register("ceo01");
    Cookie first = cookieOf(login("ceo01"));
    Cookie otherDevice = cookieOf(login("ceo01"));
    Cookie current = cookieOf(refresh(first));

    // when
    ResultActions reused = refresh(first);

    // then
    expectProblem(reused, 401, "AUTH-004");
    expectProblem(refresh(current), 401, "AUTH-004");
    expectProblem(refresh(otherDevice), 401, "AUTH-004");
    assertThat(sessions()).extracting(row -> row.get("status")).doesNotContain("ACTIVE");
  }

  @Test
  void 로그아웃하면_쿠키를_지우고_그_토큰으로는_갱신할_수_없다() throws Exception {
    // given
    register("ceo01");
    ResultActions login = login("ceo01");
    Cookie cookie = cookieOf(login);
    String access = JsonPath.read(body(login), "$.accessToken");

    // when
    ResultActions logout =
        mockMvc.perform(
            post(AUTH_URL + "/logout")
                .header(BROWSER_HEADER, "browser")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + access)
                .cookie(cookie));

    // then
    logout.andExpect(status().isNoContent());
    assertThat(cookieOf(logout).getMaxAge()).isZero();
    expectProblem(refresh(cookie), 401, "AUTH-004");
  }

  @Test
  void 비활성_사용자는_갱신할_수_없고_세션도_폐기된다() throws Exception {
    // given
    register("ceo01");
    Cookie cookie = cookieOf(login("ceo01"));
    ADMIN_JDBC.update("UPDATE issuer.users SET status = 'INACTIVE' WHERE login_id = 'ceo01'");

    // when
    ResultActions result = refresh(cookie);

    // then
    expectProblem(result, 403, "AUTH-002");
    assertThat(sessions()).extracting(row -> row.get("status")).doesNotContain("ACTIVE");
  }

  private void register(String loginId) throws Exception {
    mockMvc
        .perform(
            post(AUTH_URL + "/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(credentials(loginId)))
        .andExpect(status().isCreated());
  }

  private ResultActions login(String loginId) throws Exception {
    return mockMvc
        .perform(
            post(AUTH_URL + "/login")
                .header(BROWSER_HEADER, "browser")
                .contentType(MediaType.APPLICATION_JSON)
                .content(credentials(loginId)))
        .andExpect(status().isOk());
  }

  private ResultActions refresh(Cookie cookie) throws Exception {
    return mockMvc.perform(post(REFRESH_URL).header(BROWSER_HEADER, "browser").cookie(cookie));
  }

  private static Cookie cookieOf(ResultActions result) {
    Cookie cookie = result.andReturn().getResponse().getCookie(COOKIE);
    assertThat(cookie).isNotNull();
    return cookie;
  }

  private static List<Map<String, Object>> sessions() {
    return ADMIN_JDBC.queryForList("SELECT status, token_hash FROM issuer.sessions");
  }

  private static String credentials(String loginId) {
    return "{\"loginId\":\"%s\",\"password\":\"password1\"}".formatted(loginId);
  }

  private static String body(ResultActions result) throws Exception {
    return result.andReturn().getResponse().getContentAsString();
  }
}
