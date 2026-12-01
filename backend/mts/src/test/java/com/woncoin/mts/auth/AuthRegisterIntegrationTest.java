package com.woncoin.mts.auth;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.then;
import static org.mockito.BDDMockito.willAnswer;
import static org.mockito.BDDMockito.willReturn;
import static org.mockito.Mockito.mockingDetails;
import static org.mockito.Mockito.times;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.mts.auth.entity.User;
import com.woncoin.mts.auth.repository.UserRepository;
import com.woncoin.mts.global.support.IntegrationTestSupport;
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

  private static final String REGISTER_URL = "/api/v1/mts/auth/register";
  private static final String LOGIN_URL = "/api/v1/mts/auth/login";
  private static final String BODY =
      "{\"loginId\":\"inv01\",\"password\":\"password1\",\"name\":\"홍길동\"}";
  private static final String LOGIN_BODY = "{\"loginId\":\"inv01\",\"password\":\"password1\"}";

  @Autowired private MockMvc mockMvc;
  @Autowired private JdbcTemplate mtsJdbc;
  @Autowired private PasswordEncoder passwordEncoder;
  @Autowired private JwtDecoder jwtDecoder;

  @MockitoSpyBean private UserRepository userRepository;

  @Test
  void 회원가입하면_201이고_users와_investors에_한_행씩_서버가_정한_값으로_저장된다() throws Exception {
    // given
    String body = BODY;

    // when
    ResultActions result = register(body);

    // then
    result.andExpect(status().isCreated()).andExpect(jsonPath("$.status").value("ACTIVE"));
    Map<String, Object> user = userRow("inv01");
    assertThat(user.get("id")).isEqualTo(userId(result));
    assertThat(user.get("role")).isEqualTo("INVESTOR");
    assertThat(user.get("status")).isEqualTo("ACTIVE");
    Map<String, Object> investor = investorRow((Long) user.get("id"));
    assertThat(investor.get("id")).isEqualTo(investorId(result));
    assertThat(investor.get("customer_code")).isEqualTo("C000000001");
    assertThat(investor.get("name")).isEqualTo("홍길동");
    assertThat(investor.get("status")).isEqualTo("ACTIVE");
    assertThat(count("mts.users")).isEqualTo(1);
    assertThat(count("mts.investors")).isEqualTo(1);
  }

  @Test
  void 본문에_role_status_customerCode_customerIdentification을_섞어도_무시하고_서버가_정한_값으로_저장된다()
      throws Exception {
    // given
    String body =
        "{\"loginId\":\"inv01\",\"password\":\"password1\",\"name\":\"홍길동\",\"role\":\"ADMIN\","
            + "\"status\":\"INACTIVE\",\"userId\":999,\"investorId\":999,\"id\":999,"
            + "\"customerCode\":\"C999999999\",\"customerIdentification\":\"900101-1234567\"}";

    // when
    ResultActions result = register(body);

    // then
    result.andExpect(status().isCreated());
    Map<String, Object> user = userRow("inv01");
    assertThat(user.get("id")).isEqualTo(1L).isEqualTo(userId(result));
    assertThat(user.get("role")).isEqualTo("INVESTOR");
    assertThat(user.get("status")).isEqualTo("ACTIVE");
    Map<String, Object> investor = investorRow(1L);
    assertThat(investor.get("id")).isEqualTo(1L).isEqualTo(investorId(result));
    assertThat(investor.get("customer_code")).isEqualTo("C000000001");
    assertThat(investor.get("status")).isEqualTo("ACTIVE");
  }

  @Test
  void 앞뒤_공백이_있는_이름은_받은_그대로_저장된다() throws Exception {
    // given
    String body = "{\"loginId\":\"inv01\",\"password\":\"password1\",\"name\":\" 홍길동 \"}";

    // when
    ResultActions result = register(body);

    // then
    result.andExpect(status().isCreated());
    assertThat(investorRow(userId(result)).get("name")).isEqualTo(" 홍길동 ");
  }

  @Test
  void 비밀번호는_평문이_아니라_BCrypt_해시로_저장되고_앱의_PasswordEncoder로_검증된다() throws Exception {
    // given
    String body = BODY;

    // when
    register(body).andExpect(status().isCreated());

    // then
    String hash = (String) userRow("inv01").get("password_hash");
    assertThat(hash).isNotEqualTo("password1").matches("^\\$2[aby]\\$10\\$[./A-Za-z0-9]{53}$");
    assertThat(passwordEncoder.matches("password1", hash)).isTrue();
  }

  @Test
  void 가입한_계정으로_로그인하면_200이고_토큰의_sub가_userId_aud가_mts_role이_INVESTOR다() throws Exception {
    // given
    long userId = userId(register(BODY).andExpect(status().isCreated()));

    // when
    ResultActions result = login(LOGIN_BODY);

    // then
    result.andExpect(status().isOk());
    Jwt jwt = jwtDecoder.decode(JsonPath.read(responseBody(result), "$.accessToken"));
    assertThat(jwt.getSubject()).isEqualTo(String.valueOf(userId));
    assertThat(jwt.getAudience()).containsExactly("mts");
    assertThat(jwt.getClaimAsString("role")).isEqualTo("INVESTOR");
  }

  @Test
  void ASCII_64자_비밀번호도_실제_BCrypt로_저장되고_그_비밀번호로_로그인된다() throws Exception {
    // given
    String password = "a1" + "!~".repeat(31);
    String body = "{\"loginId\":\"inv01\",\"password\":\"" + password + "\",\"name\":\"홍길동\"}";

    // when
    ResultActions result = register(body);

    // then
    result.andExpect(status().isCreated());
    login("{\"loginId\":\"inv01\",\"password\":\"" + password + "\"}").andExpect(status().isOk());
  }

  @Test
  void 가입한_계정이라도_비밀번호가_틀리면_401_AUTH_001이다() throws Exception {
    // given
    register(BODY).andExpect(status().isCreated());

    // when
    ResultActions result = login("{\"loginId\":\"inv01\",\"password\":\"password2\"}");

    // then
    expectProblem(result, 401, "AUTH-001");
  }

  @Test
  void 같은_회원가입을_두_번_하면_두_번째는_409_AUTH_006이고_users와_investors는_한_행씩이다() throws Exception {
    // given
    register(BODY).andExpect(status().isCreated());

    // when
    ResultActions second = register(BODY);

    // then
    expectProblem(second, 409, "AUTH-006");
    assertThat(count("mts.users")).isEqualTo(1);
    assertThat(count("mts.investors")).isEqualTo(1);
  }

  @Test
  void 미리_조회를_통과해도_DB_UNIQUE_위반이면_409_AUTH_006이고_investors는_늘지_않는다() throws Exception {
    // given
    register(BODY).andExpect(status().isCreated());
    willReturn(false).given(userRepository).existsByLoginId("inv01");

    // when
    ResultActions result = register(BODY);

    // then
    expectProblem(result, 409, "AUTH-006");
    then(userRepository).should(times(2)).saveAndFlush(any(User.class));
    assertThat(count("mts.users")).isEqualTo(1);
    assertThat(count("mts.investors")).isEqualTo(1);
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
        .existsByLoginId("inv01");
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
    assertThat(count("mts.users")).isEqualTo(1);
    assertThat(count("mts.investors")).isEqualTo(1);
  }

  @Test
  void investors_저장이_실패하면_500_COMMON_999이고_users도_저장되지_않는다() throws Exception {
    // given
    Long existingUserId =
        ADMIN_JDBC.queryForObject(
            "INSERT INTO mts.users (login_id, role, status) VALUES ('other01', 'INVESTOR', 'ACTIVE')"
                + " RETURNING id",
            Long.class);
    ADMIN_JDBC.update(
        "INSERT INTO mts.investors (user_id, customer_code, name, status)"
            + " VALUES (?, 'C000000001', '김철수', 'ACTIVE')",
        existingUserId);

    // when
    ResultActions result = register(BODY);

    // then
    expectProblem(result, 500, "COMMON-999")
        .andExpect(jsonPath("$.detail").value("일시적인 오류가 발생했습니다. 잠시 후 다시 시도하세요."))
        .andExpect(jsonPath("$.instance").value(REGISTER_URL))
        .andExpect(content().string(not(containsString("uk_investors_customer_code"))))
        .andExpect(content().string(not(containsString("insert"))))
        .andExpect(content().string(not(containsString("C000000001"))));
    assertThat(count("mts.users")).isEqualTo(1);
    assertThat(count("mts.investors")).isEqualTo(1);
    assertThat(
            mtsJdbc.queryForObject(
                "SELECT count(*) FROM mts.users WHERE login_id = 'inv01'", Integer.class))
        .isZero();
  }

  @Test
  void 서로_다른_계정을_여러_번_가입하면_customer_code와_investorId가_모두_다르고_users와_investors_수가_같다()
      throws Exception {
    // given
    List<String> loginIds = List.of("inv01", "inv02", "inv03");

    // when
    for (String loginId : loginIds) {
      register("{\"loginId\":\"" + loginId + "\",\"password\":\"password1\",\"name\":\"홍길동\"}")
          .andExpect(status().isCreated());
    }

    // then
    assertThat(mtsJdbc.queryForList("SELECT customer_code FROM mts.investors", String.class))
        .containsExactlyInAnyOrder("C000000001", "C000000002", "C000000003");
    assertThat(count("mts.users")).isEqualTo(3);
    assertThat(count("mts.investors")).isEqualTo(3);
    assertThat(
            mtsJdbc.queryForObject(
                "SELECT count(*) FROM mts.users u JOIN mts.investors i ON i.user_id = u.id",
                Integer.class))
        .isEqualTo(3);
  }

  private ResultActions register(String body) throws Exception {
    return mockMvc.perform(
        post(REGISTER_URL).contentType(MediaType.APPLICATION_JSON).content(body));
  }

  private ResultActions login(String body) throws Exception {
    return mockMvc.perform(post(LOGIN_URL).contentType(MediaType.APPLICATION_JSON).content(body));
  }

  private Map<String, Object> userRow(String loginId) {
    return mtsJdbc.queryForMap(
        "SELECT id, role, status, password_hash FROM mts.users WHERE login_id = ?", loginId);
  }

  private Map<String, Object> investorRow(long userId) {
    return mtsJdbc.queryForMap(
        "SELECT id, customer_code, name, status FROM mts.investors WHERE user_id = ?", userId);
  }

  private int count(String table) {
    return mtsJdbc.queryForObject("SELECT count(*) FROM " + table, Integer.class);
  }

  private static long userId(ResultActions result) throws Exception {
    return ((Number) JsonPath.read(responseBody(result), "$.userId")).longValue();
  }

  private static long investorId(ResultActions result) throws Exception {
    return ((Number) JsonPath.read(responseBody(result), "$.investorId")).longValue();
  }

  private static String responseBody(ResultActions result) throws Exception {
    return result.andReturn().getResponse().getContentAsString();
  }
}
