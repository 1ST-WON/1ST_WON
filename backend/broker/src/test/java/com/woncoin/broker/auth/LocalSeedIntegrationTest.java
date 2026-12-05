package com.woncoin.broker.auth;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.broker.global.support.IntegrationTestSupport;
import jakarta.servlet.http.Cookie;
import java.time.Duration;
import java.util.Map;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

class LocalSeedIntegrationTest extends IntegrationTestSupport {

  private static final String LOGIN_URL = "/api/v1/broker/auth/login";
  private static final String REFRESH_URL = "/api/v1/broker/auth/refresh";
  private static final String LOGOUT_URL = "/api/v1/broker/auth/logout";
  private static final String REFRESH_COOKIE = "__Secure-broker_refresh";
  private static final String BROWSER_HEADER = "X-Broker-Auth";
  private static final String SEED_BODY = "{\"loginId\":\"staff01\",\"password\":\"password1\"}";

  @Autowired private MockMvc mockMvc;
  @Autowired private DataSource brokerDataSource;
  @Autowired private JdbcTemplate brokerJdbc;
  @Autowired private JwtDecoder jwtDecoder;

  @Test
  void 시드를_넣으면_staff01이_password1로_로그인되고_토큰은_aud_broker_role_STAFF다() throws Exception {
    // given
    runSeed();
    Map<String, Object> row = seedRow();

    // when
    ResultActions result = login(SEED_BODY);

    // then
    result.andExpect(status().isOk());
    Jwt jwt = jwtDecoder.decode(JsonPath.read(content(result), "$.accessToken"));
    assertThat(jwt.getSubject()).isEqualTo(String.valueOf(row.get("id")));
    assertThat(jwt.getAudience()).containsExactly("broker");
    assertThat(jwt.getClaimAsString("role")).isEqualTo("STAFF");
    assertThat(row.get("role")).isEqualTo("STAFF");
    assertThat(row.get("status")).isEqualTo("ACTIVE");
    assertThat((String) row.get("password_hash")).startsWith("$2a$10$").doesNotContain("password1");
  }

  @Test
  void 시드를_다시_넣으면_오류_없이_행은_하나고_비밀번호와_status가_시드_값으로_돌아온다() throws Exception {
    // given
    runSeed();
    ADMIN_JDBC.update(
        "UPDATE broker.users SET password_hash = NULL, status = 'INACTIVE' WHERE login_id = ?",
        "staff01");

    // when
    runSeed();

    // then
    assertThat(
            brokerJdbc.queryForObject(
                "SELECT count(*) FROM broker.users WHERE login_id = ?", Integer.class, "staff01"))
        .isEqualTo(1);
    assertThat(seedRow().get("status")).isEqualTo("ACTIVE");
    login(SEED_BODY).andExpect(status().isOk());
  }

  @Test
  void 시드_계정이라도_비밀번호가_틀리면_401_AUTH_001이다() throws Exception {
    // given
    runSeed();

    // when
    ResultActions result = login("{\"loginId\":\"staff01\",\"password\":\"password2\"}");

    // then
    expectProblem(result, 401, "AUTH-001");
  }

  // 로컬에서 db:seed:local이 쓰는 계정과 같은 앱 계정(broker_user)으로 실행해야 GRANT 부족을 잡을 수 있다.
  private void runSeed() {
    new ResourceDatabasePopulator(
            new FileSystemResource(localSeedDir().resolve("broker_users.sql")))
        .execute(brokerDataSource);
  }

  private Map<String, Object> seedRow() {
    return brokerJdbc.queryForMap(
        "SELECT id, role, status, password_hash FROM broker.users WHERE login_id = ?", "staff01");
  }

  private ResultActions login(String body) throws Exception {
    return mockMvc.perform(post(LOGIN_URL).contentType(MediaType.APPLICATION_JSON).content(body));
  }

  private static String content(ResultActions result) throws Exception {
    return result.andReturn().getResponse().getContentAsString();
  }

  @Test
  void 갱신하면_쿠키를_교체하고_이전_쿠키와_로그아웃한_쿠키는_사용할_수_없다() throws Exception {
    // given
    runSeed();
    var initial =
        mockMvc
            .perform(
                post(LOGIN_URL)
                    .header(BROWSER_HEADER, "browser")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(SEED_BODY))
            .andExpect(status().isOk());
    Cookie oldCookie = initial.andReturn().getResponse().getCookie(REFRESH_COOKIE);
    assertThat(oldCookie).isNotNull();
    assertThat(oldCookie.isHttpOnly()).isTrue();
    assertThat(oldCookie.getSecure()).isTrue();
    assertThat(oldCookie.getMaxAge()).isBetween(1, (int) Duration.ofHours(8).toSeconds());

    // when
    var renewal =
        mockMvc
            .perform(post(REFRESH_URL).header(BROWSER_HEADER, "browser").cookie(oldCookie))
            .andExpect(status().isOk());
    Cookie current = renewal.andReturn().getResponse().getCookie(REFRESH_COOKIE);

    // then
    assertThat(current).isNotNull();
    assertThat(current.getValue()).isNotEqualTo(oldCookie.getValue());
    assertThat(current.getMaxAge()).isLessThanOrEqualTo(oldCookie.getMaxAge());
    expectProblem(
        mockMvc.perform(post(REFRESH_URL).header(BROWSER_HEADER, "browser").cookie(oldCookie)),
        401,
        "AUTH-004");
    expectProblem(mockMvc.perform(post(REFRESH_URL).cookie(current)), 403, "COMMON-003");
    String access = JsonPath.read(content(renewal), "$.accessToken");
    mockMvc
        .perform(
            post(LOGOUT_URL)
                .header(BROWSER_HEADER, "browser")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + access)
                .cookie(current))
        .andExpect(status().isNoContent());
    expectProblem(
        mockMvc.perform(post(REFRESH_URL).header(BROWSER_HEADER, "browser").cookie(current)),
        401,
        "AUTH-004");
  }
}
