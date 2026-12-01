package com.woncoin.issuer.auth;

import static com.woncoin.issuer.global.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.then;
import static org.mockito.BDDMockito.willAnswer;
import static org.mockito.BDDMockito.willReturn;
import static org.mockito.Mockito.mockingDetails;
import static org.mockito.Mockito.times;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.issuer.auth.entity.User;
import com.woncoin.issuer.auth.repository.UserRepository;
import com.woncoin.issuer.global.support.IntegrationTestSupport;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.mockito.stubbing.Answer;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

class AuthRegisterIntegrationTest extends IntegrationTestSupport {

  private static final String REGISTER_URL = "/api/v1/issuer/auth/register";
  private static final String LOGIN_URL = "/api/v1/issuer/auth/login";
  private static final String BODY = "{\"loginId\":\"ceo01\",\"password\":\"password1\"}";

  @Autowired private MockMvc mockMvc;
  @Autowired private JdbcTemplate issuerJdbc;
  @Autowired private PasswordEncoder passwordEncoder;
  @Autowired private JwtDecoder jwtDecoder;

  @MockitoSpyBean private UserRepository userRepository;

  @Test
  void 회원가입하면_201이고_DB에_USER_ACTIVE로_저장된다() throws Exception {
    // given
    String body = BODY;

    // when
    ResultActions result = register(body);

    // then
    result.andExpect(status().isCreated());
    Map<String, Object> row = userRow("ceo01");
    assertThat(row.get("id")).isEqualTo(userId(result));
    assertThat(row.get("role")).isEqualTo("USER");
    assertThat(row.get("status")).isEqualTo("ACTIVE");
  }

  @Test
  void 본문에_role_status_userId를_섞어도_무시하고_USER_ACTIVE로_저장된다() throws Exception {
    // given
    String body =
        "{\"loginId\":\"ceo01\",\"password\":\"password1\",\"role\":\"ADMIN\","
            + "\"status\":\"INACTIVE\",\"userId\":999,\"id\":999}";

    // when
    ResultActions result = register(body);

    // then
    result.andExpect(status().isCreated());
    Map<String, Object> row = userRow("ceo01");
    assertThat(row.get("id")).isEqualTo(1L).isEqualTo(userId(result));
    assertThat(row.get("role")).isEqualTo("USER");
    assertThat(row.get("status")).isEqualTo("ACTIVE");
  }

  @Test
  void 비밀번호는_평문이_아니라_BCrypt_해시로_저장되고_앱의_PasswordEncoder로_검증된다() throws Exception {
    // given
    String body = BODY;

    // when
    register(body).andExpect(status().isCreated());

    // then
    String hash = (String) userRow("ceo01").get("password_hash");
    assertThat(hash).isNotEqualTo("password1").matches("^\\$2[aby]\\$10\\$[./A-Za-z0-9]{53}$");
    assertThat(passwordEncoder.matches("password1", hash)).isTrue();
  }

  @Test
  void 가입한_계정으로_로그인하면_200이고_토큰의_sub가_userId_role이_USER다() throws Exception {
    // given
    long userId = userId(register(BODY).andExpect(status().isCreated()));

    // when
    ResultActions result = login(BODY);

    // then
    result.andExpect(status().isOk());
    Jwt jwt = jwtDecoder.decode(JsonPath.read(content(result), "$.accessToken"));
    assertThat(jwt.getSubject()).isEqualTo(String.valueOf(userId));
    assertThat(jwt.getClaimAsString("role")).isEqualTo("USER");
  }

  @Test
  void ASCII_64자_비밀번호도_실제_BCrypt로_저장되고_그_비밀번호로_로그인된다() throws Exception {
    // given
    String password = "a1" + "!~".repeat(31);
    String body = "{\"loginId\":\"ceo01\",\"password\":\"" + password + "\"}";

    // when
    ResultActions result = register(body);

    // then
    result.andExpect(status().isCreated());
    login(body).andExpect(status().isOk());
  }

  @Test
  void 가입한_계정이라도_비밀번호가_틀리면_401_AUTH_001이다() throws Exception {
    // given
    register(BODY).andExpect(status().isCreated());

    // when
    ResultActions result = login("{\"loginId\":\"ceo01\",\"password\":\"password2\"}");

    // then
    expectProblem(result, 401, "AUTH-001");
  }

  @Test
  void 같은_회원가입을_두_번_하면_두_번째는_409_AUTH_006이고_행은_하나다() throws Exception {
    // given
    register(BODY).andExpect(status().isCreated());

    // when
    ResultActions second = register(BODY);

    // then
    expectProblem(second, 409, "AUTH-006");
    assertThat(userCount("ceo01")).isEqualTo(1);
  }

  @Test
  void 미리_조회를_통과해도_DB_UNIQUE_위반이면_409_AUTH_006이다() throws Exception {
    // given
    register(BODY).andExpect(status().isCreated());
    willReturn(false).given(userRepository).existsByLoginId("ceo01");

    // when
    ResultActions result = register(BODY);

    // then
    expectProblem(result, 409, "AUTH-006");
    then(userRepository).should(times(2)).saveAndFlush(any(User.class));
    assertThat(userCount("ceo01")).isEqualTo(1);
  }

  @Test
  void 같은_loginId로_동시에_두_번_가입하면_하나만_201이고_나머지는_409다() throws Exception {
    // given
    CyclicBarrier precheck = new CyclicBarrier(2);
    Answer<?> realRepository =
        mockingDetails(userRepository).getMockCreationSettings().getDefaultAnswer();
    willAnswer(
            invocation -> {
              boolean exists = (boolean) realRepository.answer(invocation);
              assertThat(exists).isFalse();
              precheck.await(10, TimeUnit.SECONDS);
              return exists;
            })
        .given(userRepository)
        .existsByLoginId("ceo01");
    Callable<ResultActions> request = () -> register(BODY);

    // when
    List<ResultActions> results;
    ExecutorService executor = Executors.newFixedThreadPool(2);
    Future<ResultActions> first = executor.submit(request);
    Future<ResultActions> second = executor.submit(request);
    try {
      results = List.of(first.get(30, TimeUnit.SECONDS), second.get(30, TimeUnit.SECONDS));
    } finally {
      first.cancel(true);
      second.cancel(true);
      executor.shutdownNow();
      assertThat(executor.awaitTermination(10, TimeUnit.SECONDS)).isTrue();
    }

    // then
    then(userRepository).should(times(2)).saveAndFlush(any(User.class));
    assertThat(results)
        .extracting(result -> result.andReturn().getResponse().getStatus())
        .containsExactlyInAnyOrder(201, 409);
    for (ResultActions result : results) {
      if (result.andReturn().getResponse().getStatus() == 409) {
        expectProblem(result, 409, "AUTH-006");
      }
    }
    assertThat(userCount("ceo01")).isEqualTo(1);
  }

  private ResultActions register(String body) throws Exception {
    return mockMvc.perform(
        post(REGISTER_URL).contentType(MediaType.APPLICATION_JSON).content(body));
  }

  private ResultActions login(String body) throws Exception {
    return mockMvc.perform(post(LOGIN_URL).contentType(MediaType.APPLICATION_JSON).content(body));
  }

  private Map<String, Object> userRow(String loginId) {
    return issuerJdbc.queryForMap(
        "SELECT id, role, status, password_hash FROM issuer.users WHERE login_id = ?", loginId);
  }

  private int userCount(String loginId) {
    return issuerJdbc.queryForObject(
        "SELECT count(*) FROM issuer.users WHERE login_id = ?", Integer.class, loginId);
  }

  private static long userId(ResultActions result) throws Exception {
    return ((Number) JsonPath.read(content(result), "$.userId")).longValue();
  }

  private static String content(ResultActions result) throws Exception {
    return result.andReturn().getResponse().getContentAsString();
  }
}
