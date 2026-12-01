package com.woncoin.mts.auth.controller;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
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

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.security.AuthErrorCode;
import com.woncoin.mts.auth.dto.LoginRequest;
import com.woncoin.mts.auth.dto.LoginResponse;
import com.woncoin.mts.auth.dto.RegisterRequest;
import com.woncoin.mts.auth.dto.RegisterResponse;
import com.woncoin.mts.auth.service.AuthService;
import com.woncoin.mts.global.security.SecurityTestConfig;
import com.woncoin.mts.global.security.TestTokens;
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

  private static final String LOGIN_URL = "/api/v1/mts/auth/login";
  private static final String LOGOUT_URL = "/api/v1/mts/auth/logout";
  private static final String REGISTER_URL = "/api/v1/mts/auth/register";
  private static final String VALID_BODY = "{\"loginId\":\"inv01\",\"password\":\"password1\"}";
  private static final String NAME = "홍길동";
  private static final String REGISTER_BODY = body("inv01", "password1", NAME);

  @Autowired private MockMvc mockMvc;

  @MockitoBean private AuthService authService;

  @Test
  void 로그인에_성공하면_200과_토큰_만료시각을_ISO_8601_UTC로_돌려준다() throws Exception {
    // given
    given(authService.login(new LoginRequest("inv01", "password1")))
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
        "{\"loginId\":\"inv01\"}",
        "{\"loginId\":\"inv01\",\"password\":\"\"}"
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
        "{\"loginId\":\"inv01\",\"password\":\"" + "a".repeat(65) + "\"}");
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
    String body = "loginId=inv01&password=password1";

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
  void 만료_토큰이나_issuer_broker가_발급한_토큰으로_로그아웃하면_401이다() throws Exception {
    // given
    String expired = TestTokens.expiredBy(Duration.ofSeconds(1));
    String issuer = TestTokens.issuerIssued();
    String broker = TestTokens.brokerIssued();

    // when
    ResultActions expiredResult =
        mockMvc.perform(post(LOGOUT_URL).header(HttpHeaders.AUTHORIZATION, "Bearer " + expired));
    ResultActions issuerResult =
        mockMvc.perform(post(LOGOUT_URL).header(HttpHeaders.AUTHORIZATION, "Bearer " + issuer));
    ResultActions brokerResult =
        mockMvc.perform(post(LOGOUT_URL).header(HttpHeaders.AUTHORIZATION, "Bearer " + broker));

    // then
    expectProblem(expiredResult, 401, "AUTH-005");
    expectProblem(issuerResult, 401, "AUTH-004");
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
  void 회원가입에_성공하면_201과_userId_investorId_status만_돌려준다() throws Exception {
    // given
    given(authService.register(new RegisterRequest("inv01", "password1", NAME)))
        .willReturn(new RegisterResponse(1L, 2L, "ACTIVE"));

    // when
    ResultActions result = register(REGISTER_BODY);

    // then
    result
        .andExpect(status().isCreated())
        .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
        .andExpect(header().doesNotExist(HttpHeaders.LOCATION))
        .andExpect(
            content()
                .json(
                    "{\"userId\":1,\"investorId\":2,\"status\":\"ACTIVE\"}",
                    JsonCompareMode.STRICT));
  }

  @ParameterizedTest
  @MethodSource("boundaryValidRegisterRequests")
  void loginId_password_name이_허용_경계_안이면_받은_그대로_회원가입된다(String loginId, String password, String name)
      throws Exception {
    // given
    given(authService.register(any())).willReturn(new RegisterResponse(1L, 1L, "ACTIVE"));

    // when
    ResultActions result = register(body(loginId, password, name));

    // then
    result.andExpect(status().isCreated());
    then(authService).should().register(new RegisterRequest(loginId, password, name));
  }

  static Stream<Arguments> boundaryValidRegisterRequests() {
    return Stream.of(
        Arguments.of("abcd", "password1", NAME),
        Arguments.of("a" + "1".repeat(19), "password1", NAME),
        Arguments.of("inv01", "abcdefg1", NAME),
        Arguments.of("inv01", "a1" + "!~".repeat(31), NAME),
        Arguments.of("inv01", "Pa$$w0rd!@#", NAME),
        Arguments.of("inv01", "password1", "김"),
        Arguments.of("inv01", "password1", "가".repeat(50)),
        Arguments.of("inv01", "password1", "Hong Gildong"),
        Arguments.of("inv01", "password1", " 홍길동 "));
  }

  @Test
  void 본문의_customerIdentification_role_status_customerCode는_무시하고_회원가입된다() throws Exception {
    // given
    String body =
        "{\"loginId\":\"inv01\",\"password\":\"password1\",\"name\":\"홍길동\","
            + "\"customerIdentification\":\"900101-1234567\",\"role\":\"ADMIN\","
            + "\"status\":\"INACTIVE\",\"customerCode\":\"C999999999\",\"investorId\":9}";
    given(authService.register(any())).willReturn(new RegisterResponse(1L, 1L, "ACTIVE"));

    // when
    ResultActions result = register(body);

    // then
    result.andExpect(status().isCreated());
    then(authService).should().register(new RegisterRequest("inv01", "password1", NAME));
  }

  @Test
  void 이미_사용_중인_loginId면_409_AUTH_006이고_WWW_Authenticate_헤더가_없다() throws Exception {
    // given
    given(authService.register(any()))
        .willThrow(new BusinessException(AuthErrorCode.DUPLICATE_LOGIN_ID));

    // when
    ResultActions result = register(REGISTER_BODY);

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
        body("Inv01", "password1"),
        body("1inv", "password1"),
        body("abc", "password1"),
        body("a".repeat(21), "password1"),
        body("inv_01", "password1"),
        body("inv-01", "password1"),
        body(" inv01", "password1"),
        body("inv 01", "password1"),
        body("inv01 ", "password1"),
        "{\"loginId\":\"inv01\\n\",\"password\":\"password1\"}",
        body("ínv01", "password1"),
        body("투자01", "password1"),
        body("", "password1"),
        "{\"loginId\":null,\"password\":\"password1\",\"name\":\"홍길동\"}",
        "{\"password\":\"password1\",\"name\":\"홍길동\"}",
        "{\"loginId\":[\"inv01\"],\"password\":\"password1\",\"name\":\"홍길동\"}");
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
        body("inv01", "abcdef1"),
        body("inv01", "a1" + "a".repeat(63)),
        body("inv01", "abcdefgh"),
        body("inv01", "12345678"),
        body("inv01", ""),
        "{\"loginId\":\"inv01\",\"password\":null,\"name\":\"홍길동\"}",
        "{\"loginId\":\"inv01\",\"name\":\"홍길동\"}");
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
        body("inv01", "password1가"),
        body("inv01", "passwórd1"),
        body("inv01", "password1😀"),
        body("inv01", "pass word1"),
        body("inv01", " password1"),
        body("inv01", "password1 "),
        "{\"loginId\":\"inv01\",\"password\":\"password1\\t\",\"name\":\"홍길동\"}");
  }

  @ParameterizedTest
  @MethodSource("invalidNameBodies")
  void name이_없거나_공백뿐이거나_50자를_넘으면_회원가입은_400_COMMON_001이다(String body) throws Exception {
    // given
    String request = body;

    // when
    ResultActions result = register(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    then(authService).should(never()).register(any());
  }

  static Stream<String> invalidNameBodies() {
    return Stream.of(
        "{\"loginId\":\"inv01\",\"password\":\"password1\"}",
        "{\"loginId\":\"inv01\",\"password\":\"password1\",\"name\":null}",
        body("inv01", "password1", ""),
        body("inv01", "password1", "   "),
        body("inv01", "password1", "\u3000"),
        body("inv01", "password1", "가".repeat(51)),
        "{\"loginId\":\"inv01\",\"password\":\"password1\",\"name\":[\"홍길동\"]}");
  }

  @ParameterizedTest
  @MethodSource("controlCharacterNameBodies")
  void name에_줄바꿈_탭_같은_제어_문자가_있으면_회원가입은_400_COMMON_001이다(String body) throws Exception {
    // given
    String request = body;

    // when
    ResultActions result = register(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    then(authService).should(never()).register(any());
  }

  static Stream<String> controlCharacterNameBodies() {
    return Stream.of(
        "{\"loginId\":\"inv01\",\"password\":\"password1\",\"name\":\"홍길\\n동\"}",
        "{\"loginId\":\"inv01\",\"password\":\"password1\",\"name\":\"홍길동\\r\"}",
        "{\"loginId\":\"inv01\",\"password\":\"password1\",\"name\":\"\\t홍길동\"}",
        "{\"loginId\":\"inv01\",\"password\":\"password1\",\"name\":\"홍길동\\u0000\"}",
        "{\"loginId\":\"inv01\",\"password\":\"password1\",\"name\":\"홍\\u001b길동\"}",
        "{\"loginId\":\"inv01\",\"password\":\"password1\",\"name\":\"홍길동\\u007f\"}");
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
    String body = "loginId=inv01&password=password1";

    // when
    ResultActions result =
        mockMvc.perform(post(REGISTER_URL).contentType(MediaType.TEXT_PLAIN).content(body));

    // then
    expectProblem(result, 415, "COMMON-002");
  }

  @Test
  void 토큰_없이_회원가입하면_201이고_토큰을_발급하지_않는다() throws Exception {
    // given
    given(authService.register(any())).willReturn(new RegisterResponse(1L, 1L, "ACTIVE"));

    // when
    ResultActions result = register(REGISTER_BODY);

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
    given(authService.register(any())).willReturn(new RegisterResponse(1L, 1L, "ACTIVE"));

    // when
    ResultActions result =
        mockMvc.perform(
            post(REGISTER_URL)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(REGISTER_BODY));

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

  private ResultActions register(String body) throws Exception {
    return mockMvc.perform(
        post(REGISTER_URL).contentType(MediaType.APPLICATION_JSON).content(body));
  }

  private static String body(String loginId, String password) {
    return body(loginId, password, NAME);
  }

  private static String body(String loginId, String password, String name) {
    return "{\"loginId\":\""
        + loginId
        + "\",\"password\":\""
        + password
        + "\",\"name\":\""
        + name
        + "\"}";
  }

  private ResultActions login(String body) throws Exception {
    return mockMvc.perform(post(LOGIN_URL).contentType(MediaType.APPLICATION_JSON).content(body));
  }
}
