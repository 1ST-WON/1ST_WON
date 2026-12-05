package com.woncoin.broker.auth.controller;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.auth.dto.LoginRequest;
import com.woncoin.broker.auth.dto.LoginResponse;
import com.woncoin.broker.auth.dto.MeResponse;
import com.woncoin.broker.auth.entity.UserRole;
import com.woncoin.broker.auth.entity.UserStatus;
import com.woncoin.broker.auth.service.AuthService;
import com.woncoin.broker.auth.service.RefreshTokenService;
import com.woncoin.broker.global.security.SecurityTestConfig;
import com.woncoin.broker.global.security.TestTokens;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.security.AuthErrorCode;
import java.time.Duration;
import java.time.Instant;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

@WebMvcTest(controllers = AuthController.class, properties = "jwt.secret=" + TestTokens.SECRET)
@Import(SecurityTestConfig.class)
class AuthControllerTest {

  private static final String LOGIN_URL = "/api/v1/broker/auth/login";
  private static final String LOGOUT_URL = "/api/v1/broker/auth/logout";
  private static final String ME_URL = "/api/v1/broker/auth/me";
  private static final String VALID_BODY = "{\"loginId\":\"staff01\",\"password\":\"password1\"}";

  @Autowired private MockMvc mockMvc;

  @MockitoBean private AuthService authService;
  @MockitoBean private RefreshTokenService refreshTokens;

  @Test
  void 인증된_직원의_본인_정보만_반환한다() throws Exception {
    // given
    given(authService.me(1L)).willReturn(new MeResponse("1", UserRole.STAFF, UserStatus.ACTIVE));

    // when
    var result =
        mockMvc.perform(
            get(ME_URL)
                .param("userId", "2")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + TestTokens.valid()));

    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    """
                    {"userId":"1","role":"STAFF","status":"ACTIVE"}
                    """));
    then(authService).should().me(1L);
  }

  @Test
  void 토큰이_없거나_다른_서비스_토큰이면_조회하지_않는다() throws Exception {
    // given
    String token = TestTokens.issuerIssued();

    // when
    var missing = mockMvc.perform(get(ME_URL));
    var invalid = mockMvc.perform(get(ME_URL).header(HttpHeaders.AUTHORIZATION, "Bearer " + token));

    // then
    expectProblem(missing, 401, "AUTH-003");
    expectProblem(invalid, 401, "AUTH-004");
    then(authService).should(never()).me(org.mockito.ArgumentMatchers.anyLong());
  }

  @Test
  void 로그인에_성공하면_200과_토큰_만료시각을_ISO_8601_UTC로_돌려준다() throws Exception {
    // given
    given(authService.login(new LoginRequest("staff01", "password1")))
        .willReturn(new LoginResponse("token", Instant.parse("2026-11-30T01:00:00Z")));

    // when
    ResultActions result = login(VALID_BODY);

    // then
    result
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.accessToken").value("token"))
        .andExpect(jsonPath("$.expiresAt").value("2026-11-30T01:00:00Z"));
  }

  @Test
  void 로그인에_실패하면_401_AUTH_001과_WWW_Authenticate_헤더를_돌려준다() throws Exception {
    // given
    given(authService.login(any())).willThrow(new BusinessException(AuthErrorCode.LOGIN_FAILED));

    // when
    ResultActions result = login(VALID_BODY);

    // then
    expectProblem(result, 401, "AUTH-001")
        .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"))
        .andExpect(jsonPath("$.detail").value("아이디 또는 비밀번호가 올바르지 않습니다."));
  }

  @Test
  void 비활성_계정이면_403_AUTH_002를_돌려준다() throws Exception {
    // given
    given(authService.login(any()))
        .willThrow(new BusinessException(AuthErrorCode.INACTIVE_ACCOUNT));

    // when
    ResultActions result = login(VALID_BODY);

    // then
    expectProblem(result, 403, "AUTH-002");
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "{\"password\":\"password1\"}",
        "{\"loginId\":\"\",\"password\":\"password1\"}",
        "{\"loginId\":\"   \",\"password\":\"password1\"}",
        "{\"loginId\":\"staff01\"}",
        "{\"loginId\":\"staff01\",\"password\":\"\"}"
      })
  void loginId나_password가_없거나_비었으면_400_COMMON_001이다(String body) throws Exception {
    // given
    String request = body;

    // when
    ResultActions result = login(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    then(authService).should(never()).login(any());
  }

  @ParameterizedTest
  @MethodSource("tooLongBodies")
  void loginId가_20자를_넘거나_password가_64자를_넘으면_400_COMMON_001이다(String body) throws Exception {
    // given
    String request = body;

    // when
    ResultActions result = login(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    then(authService).should(never()).login(any());
  }

  static Stream<String> tooLongBodies() {
    return Stream.of(
        "{\"loginId\":\"" + "a".repeat(21) + "\",\"password\":\"password1\"}",
        "{\"loginId\":\"staff01\",\"password\":\"" + "a".repeat(65) + "\"}");
  }

  @Test
  void JSON이_깨졌으면_400_COMMON_001이다() throws Exception {
    // given
    String body = "{\"loginId\":";

    // when
    ResultActions result = login(body);

    // then
    expectProblem(result, 400, "COMMON-001");
  }

  @Test
  void Content_Type이_JSON이_아니면_415_COMMON_002다() throws Exception {
    // given
    String body = "loginId=staff01&password=password1";

    // when
    ResultActions result =
        mockMvc.perform(post(LOGIN_URL).contentType(MediaType.TEXT_PLAIN).content(body));

    // then
    expectProblem(result, 415, "COMMON-002");
  }

  @ParameterizedTest
  @MethodSource("badTokens")
  void 만료되거나_위조된_토큰을_붙여도_로그인은_정상_처리된다(String token) throws Exception {
    // given
    given(authService.login(any()))
        .willReturn(new LoginResponse("token", Instant.parse("2026-11-30T01:00:00Z")));

    // when
    ResultActions result =
        mockMvc.perform(
            post(LOGIN_URL)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(VALID_BODY));

    // then
    result.andExpect(status().isOk());
  }

  static Stream<String> badTokens() {
    return Stream.of(TestTokens.expiredBy(Duration.ofHours(2)), "forged.token.value");
  }

  @Test
  void 같은_로그인을_두_번_하면_둘_다_성공하고_Idempotency_Key가_필요없다() throws Exception {
    // given
    given(authService.login(any()))
        .willReturn(new LoginResponse("token", Instant.parse("2026-11-30T01:00:00Z")));

    // when
    ResultActions first = login(VALID_BODY);
    ResultActions second = login(VALID_BODY);

    // then
    first.andExpect(status().isOk());
    second.andExpect(status().isOk());
    then(authService).should(times(2)).login(any());
  }

  @Test
  void 처리기가_없는_예외가_나면_500_COMMON_999_공통_형식이고_예외_내용은_응답에_없다() throws Exception {
    // given
    given(authService.login(any()))
        .willThrow(new IllegalStateException("SELECT password_hash FROM broker.users"));

    // when
    ResultActions result = login(VALID_BODY);

    // then
    expectProblem(result, 500, "COMMON-999")
        .andExpect(jsonPath("$.detail").value("일시적인 오류가 발생했습니다. 잠시 후 다시 시도하세요."))
        .andExpect(jsonPath("$.instance").value(LOGIN_URL))
        .andExpect(header().doesNotExist(HttpHeaders.WWW_AUTHENTICATE))
        .andExpect(content().string(not(containsString("SELECT"))))
        .andExpect(content().string(not(containsString("password_hash"))));
  }

  @Test
  void 인증된_로그아웃은_204이고_본문이_없다() throws Exception {
    // given
    String token = TestTokens.valid();

    // when
    ResultActions result =
        mockMvc.perform(post(LOGOUT_URL).header(HttpHeaders.AUTHORIZATION, "Bearer " + token));

    // then
    result.andExpect(status().isNoContent()).andExpect(content().string(""));
  }

  @Test
  void 토큰_없이_로그아웃하면_401_AUTH_003이다() throws Exception {
    // given
    String url = LOGOUT_URL;

    // when
    ResultActions result = mockMvc.perform(post(url));

    // then
    expectProblem(result, 401, "AUTH-003")
        .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"));
  }

  @Test
  void 만료_토큰이나_issuer가_발급한_토큰으로_로그아웃하면_401이다() throws Exception {
    // given
    String expired = TestTokens.expiredBy(Duration.ofSeconds(1));
    String issuer = TestTokens.issuerIssued();

    // when
    ResultActions expiredResult =
        mockMvc.perform(post(LOGOUT_URL).header(HttpHeaders.AUTHORIZATION, "Bearer " + expired));
    ResultActions issuerResult =
        mockMvc.perform(post(LOGOUT_URL).header(HttpHeaders.AUTHORIZATION, "Bearer " + issuer));

    // then
    expectProblem(expiredResult, 401, "AUTH-005");
    expectProblem(issuerResult, 401, "AUTH-004");
  }

  @Test
  void 같은_토큰으로_로그아웃을_두_번_해도_둘_다_204다() throws Exception {
    // given
    String token = TestTokens.valid();

    // when
    ResultActions first =
        mockMvc.perform(post(LOGOUT_URL).header(HttpHeaders.AUTHORIZATION, "Bearer " + token));
    ResultActions second =
        mockMvc.perform(post(LOGOUT_URL).header(HttpHeaders.AUTHORIZATION, "Bearer " + token));

    // then
    first.andExpect(status().isNoContent());
    second.andExpect(status().isNoContent());
  }

  private ResultActions login(String body) throws Exception {
    return mockMvc.perform(post(LOGIN_URL).contentType(MediaType.APPLICATION_JSON).content(body));
  }
}
