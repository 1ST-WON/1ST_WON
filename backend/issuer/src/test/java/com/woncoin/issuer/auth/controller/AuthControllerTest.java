package com.woncoin.issuer.auth.controller;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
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

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.security.AuthErrorCode;
import com.woncoin.issuer.auth.dto.LoginRequest;
import com.woncoin.issuer.auth.dto.LoginResponse;
import com.woncoin.issuer.auth.dto.MeResponse;
import com.woncoin.issuer.auth.dto.RegisterRequest;
import com.woncoin.issuer.auth.dto.RegisterResponse;
import com.woncoin.issuer.auth.entity.UserRole;
import com.woncoin.issuer.auth.entity.UserStatus;
import com.woncoin.issuer.auth.service.AuthService;
import com.woncoin.issuer.auth.service.RefreshTokenService;
import com.woncoin.issuer.global.security.SecurityTestConfig;
import com.woncoin.issuer.global.security.TestTokens;
import java.time.Duration;
import java.time.Instant;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

@WebMvcTest(controllers = AuthController.class, properties = "jwt.secret=" + TestTokens.SECRET)
@Import(SecurityTestConfig.class)
class AuthControllerTest {

  private static final String LOGIN_URL = "/api/v1/issuer/auth/login";
  private static final String LOGOUT_URL = "/api/v1/issuer/auth/logout";
  private static final String ME_URL = "/api/v1/issuer/auth/me";
  private static final String REGISTER_URL = "/api/v1/issuer/auth/register";
  private static final String VALID_BODY = "{\"loginId\":\"ceo01\",\"password\":\"password1\"}";

  @Autowired private MockMvc mockMvc;

  @MockitoBean private AuthService authService;
  @MockitoBean private RefreshTokenService refreshTokens;

  @Test
  void 로그인에_성공하면_200과_토큰_만료시각을_ISO_8601_UTC로_돌려준다() throws Exception {
    // given
    given(authService.login(new LoginRequest("ceo01", "password1")))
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
        "{\"loginId\":\"ceo01\"}",
        "{\"loginId\":\"ceo01\",\"password\":\"\"}"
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
        "{\"loginId\":\"ceo01\",\"password\":\"" + "a".repeat(65) + "\"}");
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
    String body = "loginId=ceo01&password=password1";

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
        .willThrow(new IllegalStateException("SELECT password_hash FROM issuer.users"));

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
  void 만료_토큰이나_aud가_broker인_토큰으로_로그아웃하면_401이다() throws Exception {
    // given
    String expired = TestTokens.expiredBy(Duration.ofSeconds(1));
    String broker =
        TestTokens.hs256(TestTokens.validClaims().audience("broker").build(), TestTokens.SECRET);

    // when
    ResultActions expiredResult =
        mockMvc.perform(post(LOGOUT_URL).header(HttpHeaders.AUTHORIZATION, "Bearer " + expired));
    ResultActions brokerResult =
        mockMvc.perform(post(LOGOUT_URL).header(HttpHeaders.AUTHORIZATION, "Bearer " + broker));

    // then
    expectProblem(expiredResult, 401, "AUTH-005");
    expectProblem(brokerResult, 401, "AUTH-004");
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

  @Test
  void 회원가입에_성공하면_201과_userId_loginId만_돌려준다() throws Exception {
    // given
    given(authService.register(new RegisterRequest("ceo01", "password1")))
        .willReturn(new RegisterResponse("1", "ceo01"));

    // when
    ResultActions result = register(VALID_BODY);

    // then
    result
        .andExpect(status().isCreated())
        .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
        .andExpect(header().doesNotExist(HttpHeaders.LOCATION))
        .andExpect(
            content().json("{\"userId\":\"1\",\"loginId\":\"ceo01\"}", JsonCompareMode.STRICT));
  }

  @ParameterizedTest
  @MethodSource("boundaryValidRegisterRequests")
  void loginId와_password가_허용_경계_안이면_회원가입된다(String loginId, String password) throws Exception {
    // given
    given(authService.register(any())).willReturn(new RegisterResponse("1", loginId));

    // when
    ResultActions result = register(body(loginId, password));

    // then
    result.andExpect(status().isCreated());
    then(authService).should().register(new RegisterRequest(loginId, password));
  }

  static Stream<Arguments> boundaryValidRegisterRequests() {
    return Stream.of(
        Arguments.of("abcd", "password1"),
        Arguments.of("a" + "1".repeat(19), "password1"),
        Arguments.of("ceo01", "abcdefg1"),
        Arguments.of("ceo01", "a1" + "!~".repeat(31)),
        Arguments.of("ceo01", "Pa$$w0rd!@#"));
  }

  @Test
  void 이미_사용_중인_loginId면_409_AUTH_006이고_WWW_Authenticate_헤더가_없다() throws Exception {
    // given
    given(authService.register(any()))
        .willThrow(new BusinessException(AuthErrorCode.DUPLICATE_LOGIN_ID));

    // when
    ResultActions result = register(VALID_BODY);

    // then
    expectProblem(result, 409, "AUTH-006")
        .andExpect(jsonPath("$.detail").value("이미 사용 중인 아이디입니다."))
        .andExpect(jsonPath("$.instance").value(REGISTER_URL))
        .andExpect(header().doesNotExist(HttpHeaders.WWW_AUTHENTICATE));
  }

  @ParameterizedTest
  @MethodSource("invalidLoginIdBodies")
  void loginId_형식이_틀리면_회원가입은_400_COMMON_001이다(String body) throws Exception {
    // given
    String request = body;

    // when
    ResultActions result = register(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    then(authService).should(never()).register(any());
  }

  static Stream<String> invalidLoginIdBodies() {
    return Stream.of(
        body("Ceo01", "password1"),
        body("1ceo", "password1"),
        body("abc", "password1"),
        body("a".repeat(21), "password1"),
        body("ceo_01", "password1"),
        body("ceo-01", "password1"),
        body(" ceo01", "password1"),
        body("ceo 01", "password1"),
        body("ceo01 ", "password1"),
        "{\"loginId\":\"ceo01\\n\",\"password\":\"password1\"}",
        body("céo01", "password1"),
        body("사장01", "password1"),
        body("", "password1"),
        "{\"loginId\":null,\"password\":\"password1\"}",
        "{\"password\":\"password1\"}",
        "{\"loginId\":[\"ceo01\"],\"password\":\"password1\"}");
  }

  @ParameterizedTest
  @MethodSource("invalidPasswordBodies")
  void password_형식이_틀리면_회원가입은_400_COMMON_001이다(String body) throws Exception {
    // given
    String request = body;

    // when
    ResultActions result = register(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    then(authService).should(never()).register(any());
  }

  static Stream<String> invalidPasswordBodies() {
    return Stream.of(
        body("ceo01", "abcdef1"),
        body("ceo01", "a1" + "a".repeat(63)),
        body("ceo01", "abcdefgh"),
        body("ceo01", "12345678"),
        body("ceo01", ""),
        "{\"loginId\":\"ceo01\",\"password\":null}",
        "{\"loginId\":\"ceo01\"}");
  }

  @ParameterizedTest
  @MethodSource("nonAsciiOrWhitespacePasswordBodies")
  void password에_공백이나_비ASCII_문자가_있으면_회원가입은_400_COMMON_001이다(String body) throws Exception {
    // given
    String request = body;

    // when
    ResultActions result = register(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    then(authService).should(never()).register(any());
  }

  static Stream<String> nonAsciiOrWhitespacePasswordBodies() {
    return Stream.of(
        body("ceo01", "password1가"),
        body("ceo01", "passwórd1"),
        body("ceo01", "password1😀"),
        body("ceo01", "pass word1"),
        body("ceo01", " password1"),
        body("ceo01", "password1 "),
        "{\"loginId\":\"ceo01\",\"password\":\"password1\\t\"}");
  }

  @ParameterizedTest
  @ValueSource(strings = {"{\"loginId\":", ""})
  void 회원가입_본문이_깨졌거나_비었으면_400_COMMON_001이다(String body) throws Exception {
    // given
    String request = body;

    // when
    ResultActions result = register(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    then(authService).should(never()).register(any());
  }

  @Test
  void 회원가입_Content_Type이_JSON이_아니면_415_COMMON_002다() throws Exception {
    // given
    String body = "loginId=ceo01&password=password1";

    // when
    ResultActions result =
        mockMvc.perform(post(REGISTER_URL).contentType(MediaType.TEXT_PLAIN).content(body));

    // then
    expectProblem(result, 415, "COMMON-002");
  }

  @Test
  void 토큰_없이_회원가입하면_201이고_토큰을_발급하지_않는다() throws Exception {
    // given
    given(authService.register(any())).willReturn(new RegisterResponse("1", "ceo01"));

    // when
    ResultActions result = register(VALID_BODY);

    // then
    result
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.accessToken").doesNotExist())
        .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE))
        .andExpect(header().doesNotExist(HttpHeaders.AUTHORIZATION));
  }

  @ParameterizedTest
  @MethodSource("badRegisterTokens")
  void 만료되거나_위조된_토큰을_붙여도_회원가입은_201이다(String token) throws Exception {
    // given
    given(authService.register(any())).willReturn(new RegisterResponse("1", "ceo01"));

    // when
    ResultActions result =
        mockMvc.perform(
            post(REGISTER_URL)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(VALID_BODY));

    // then
    result.andExpect(status().isCreated());
  }

  static Stream<String> badRegisterTokens() {
    return Stream.of(
        TestTokens.expiredBy(Duration.ofHours(2)),
        "forged.token.value",
        TestTokens.hs256(TestTokens.validClaims().build(), TestTokens.OTHER_SECRET));
  }

  @Test
  void 회원가입_경로라도_POST가_아니면_토큰_없이_401_AUTH_003이다() throws Exception {
    // given
    String url = REGISTER_URL;

    // when
    ResultActions result = mockMvc.perform(get(url));

    // then
    expectProblem(result, 401, "AUTH-003");
  }

  @Test
  void 정상_토큰으로_내_정보를_조회하면_200과_문자열_userId_role_status를_돌려준다() throws Exception {
    // given
    String token = meToken();
    given(authService.me(42L)).willReturn(new MeResponse("42", UserRole.USER, UserStatus.ACTIVE));

    // when
    ResultActions result = me("Bearer " + token);

    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"userId\":\"42\",\"role\":\"USER\",\"status\":\"ACTIVE\"}",
                    JsonCompareMode.STRICT));
    then(authService).should(times(1)).me(42L);
  }

  @Test
  void 토큰_없이_내_정보를_조회하면_401_AUTH_003이고_서비스를_부르지_않는다() throws Exception {
    // given
    String url = ME_URL;

    // when
    ResultActions result = mockMvc.perform(get(url));

    // then
    expectProblem(result, 401, "AUTH-003")
        .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"));
    then(authService).should(never()).me(anyLong());
  }

  @ParameterizedTest
  @ValueSource(strings = {"Basic dXNlcjpwYXNz", "Token abc"})
  void Bearer가_아닌_형식으로_내_정보를_조회하면_401_AUTH_003이다(String authorization) throws Exception {
    // given
    String header = authorization;

    // when
    ResultActions result = me(header);

    // then
    expectProblem(result, 401, "AUTH-003");
    then(authService).should(never()).me(anyLong());
  }

  @ParameterizedTest
  @MethodSource("invalidMeTokens")
  void 서명_알고리즘_형식이_잘못된_토큰으로_내_정보를_조회하면_401_AUTH_004다(String token) throws Exception {
    // given
    String header = "Bearer " + token;

    // when
    ResultActions result = me(header);

    // then
    expectProblem(result, 401, "AUTH-004")
        .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"));
    then(authService).should(never()).me(anyLong());
  }

  static Stream<String> invalidMeTokens() {
    return Stream.of(
        TestTokens.hs256(TestTokens.validClaims().build(), TestTokens.OTHER_SECRET),
        TestTokens.unsigned(TestTokens.validClaims().build()),
        TestTokens.rs256(TestTokens.validClaims().build()),
        "not-a-jwt");
  }

  @Test
  void 만료된_토큰으로_내_정보를_조회하면_401_AUTH_005다() throws Exception {
    // given
    String header = "Bearer " + TestTokens.expiredBy(Duration.ofSeconds(1));

    // when
    ResultActions result = me(header);

    // then
    expectProblem(result, 401, "AUTH-005");
    then(authService).should(never()).me(anyLong());
  }

  @ParameterizedTest
  @ValueSource(strings = {"broker", "mts"})
  void aud가_다른_서비스인_토큰으로_내_정보를_조회하면_401_AUTH_004다(String audience) throws Exception {
    // given
    String token =
        TestTokens.hs256(TestTokens.validClaims().audience(audience).build(), TestTokens.SECRET);

    // when
    ResultActions result = me("Bearer " + token);

    // then
    expectProblem(result, 401, "AUTH-004");
    then(authService).should(never()).me(anyLong());
  }

  @Test
  void 내_정보_조회에서_비활성_사용자면_403_AUTH_002다() throws Exception {
    // given
    String token = meToken();
    given(authService.me(42L)).willThrow(new BusinessException(AuthErrorCode.INACTIVE_ACCOUNT));

    // when
    ResultActions result = me("Bearer " + token);

    // then
    expectProblem(result, 403, "AUTH-002")
        .andExpect(header().doesNotExist(HttpHeaders.WWW_AUTHENTICATE));
  }

  @Test
  void 내_정보_조회에서_사용자가_없으면_401_AUTH_004다() throws Exception {
    // given
    String token = meToken();
    given(authService.me(42L)).willThrow(new BusinessException(AuthErrorCode.INVALID_TOKEN));

    // when
    ResultActions result = me("Bearer " + token);

    // then
    expectProblem(result, 401, "AUTH-004")
        .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"));
  }

  private static String meToken() {
    return TestTokens.hs256(TestTokens.validClaims().subject("42").build(), TestTokens.SECRET);
  }

  private ResultActions me(String authorization) throws Exception {
    return mockMvc.perform(get(ME_URL).header(HttpHeaders.AUTHORIZATION, authorization));
  }

  private ResultActions register(String body) throws Exception {
    return mockMvc.perform(
        post(REGISTER_URL).contentType(MediaType.APPLICATION_JSON).content(body));
  }

  private static String body(String loginId, String password) {
    return "{\"loginId\":\"" + loginId + "\",\"password\":\"" + password + "\"}";
  }

  private ResultActions login(String body) throws Exception {
    return mockMvc.perform(post(LOGIN_URL).contentType(MediaType.APPLICATION_JSON).content(body));
  }
}
