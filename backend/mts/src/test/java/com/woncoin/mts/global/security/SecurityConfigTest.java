package com.woncoin.mts.global.security;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.nimbusds.jwt.JWTClaimsSet;
import com.woncoin.mts.auth.controller.AuthController;
import com.woncoin.mts.auth.service.AuthService;
import java.time.Duration;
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

@WebMvcTest(
    controllers = {TestProtectedController.class, AuthController.class},
    properties = "jwt.secret=" + TestTokens.SECRET)
@Import(SecurityTestConfig.class)
class SecurityConfigTest {

  private static final String PROTECTED_URL = "/api/v1/mts/__test";

  @Autowired private MockMvc mockMvc;

  @MockitoBean private AuthService authService;

  @Test
  void aud가_mts인_정상_토큰이면_보호_API에_접근하고_userId와_role을_꺼낼_수_있다() throws Exception {
    // given
    String token = TestTokens.valid();

    // when
    ResultActions result = getProtected("Bearer " + token);

    // then
    result
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.userId").value("1"))
        .andExpect(jsonPath("$.role").value("INVESTOR"));
  }

  @Test
  void Authorization_헤더가_없으면_401_AUTH_003이다() throws Exception {
    // given
    String url = PROTECTED_URL;

    // when
    ResultActions result = mockMvc.perform(get(url));

    // then
    expectUnauthorized(result, "AUTH-003");
  }

  @ParameterizedTest
  @ValueSource(strings = {"Basic dXNlcjpwYXNz", "Token abc"})
  void Bearer가_아닌_형식이면_401_AUTH_003이다(String authorization) throws Exception {
    // given
    String header = authorization;

    // when
    ResultActions result = getProtected(header);

    // then
    expectUnauthorized(result, "AUTH-003");
  }

  @Test
  void 만료_토큰이면_401_AUTH_005다() throws Exception {
    // given
    String token = TestTokens.expiredBy(Duration.ofSeconds(1));

    // when
    ResultActions result = getProtected("Bearer " + token);

    // then
    expectUnauthorized(result, "AUTH-005");
  }

  @ParameterizedTest
  @MethodSource("invalidTokens")
  void 서명_형식_알고리즘_aud_클레임이_잘못된_토큰이면_401_AUTH_004다(String token) throws Exception {
    // given
    String header = "Bearer " + token;

    // when
    ResultActions result = getProtected(header);

    // then
    expectUnauthorized(result, "AUTH-004");
  }

  static Stream<String> invalidTokens() {
    JWTClaimsSet valid = TestTokens.validClaims().build();
    return Stream.of(
        TestTokens.hs256(valid, TestTokens.OTHER_SECRET),
        TestTokens.unsigned(valid),
        TestTokens.rs256(valid),
        "not-a-jwt",
        TestTokens.hs256(TestTokens.validClaims().audience("issuer").build(), TestTokens.SECRET),
        TestTokens.hs256(TestTokens.validClaims().audience("broker").build(), TestTokens.SECRET),
        TestTokens.hs256(
            TestTokens.validClaims().audience((String) null).build(), TestTokens.SECRET),
        TestTokens.hs256(TestTokens.validClaims().expirationTime(null).build(), TestTokens.SECRET),
        TestTokens.hs256(TestTokens.validClaims().subject("abc").build(), TestTokens.SECRET),
        TestTokens.hs256(
            TestTokens.validClaims().claim("role", "ADMIN").build(), TestTokens.SECRET),
        TestTokens.hs256(TestTokens.validClaims().claim("role", "USER").build(), TestTokens.SECRET),
        TestTokens.hs256(
            TestTokens.validClaims().claim("role", "STAFF").build(), TestTokens.SECRET),
        TestTokens.issuerIssued(),
        TestTokens.brokerIssued());
  }

  @Test
  void 로그아웃한_토큰도_만료_전에는_보호_API에_접근된다() throws Exception {
    // given
    String token = TestTokens.valid();
    mockMvc
        .perform(
            post("/api/v1/mts/auth/logout").header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
        .andExpect(status().isNoContent());

    // when
    ResultActions result = getProtected("Bearer " + token);

    // then
    result.andExpect(status().isOk());
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "/api/v1/files/1",
        "/api/v1/internal/ledger/health",
        "/api/v1/issuer/__test",
        "/api/v1/broker/__test"
      })
  void mts_밖의_경로는_토큰이_없으면_401_AUTH_003이다(String url) throws Exception {
    // given
    String path = url;

    // when
    ResultActions result = mockMvc.perform(get(path));

    // then
    expectUnauthorized(result, "AUTH-003");
  }

  @ParameterizedTest
  @ValueSource(
      strings = {"/api/v1/files/1", "/api/v1/internal/ledger/health", "/api/v1/broker/__test"})
  void mts_밖의_경로는_정상_토큰이어도_403_COMMON_003이다(String url) throws Exception {
    // given
    String token = TestTokens.valid();

    // when
    ResultActions result =
        mockMvc.perform(get(url).header(HttpHeaders.AUTHORIZATION, "Bearer " + token));

    // then
    expectProblem(result, 403, "COMMON-003");
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "/api/v1/issuer/auth/login",
        "/api/v1/issuer/auth/register",
        "/api/v1/broker/auth/login"
      })
  void issuer와_broker의_공개_경로는_mts에서_공개가_아니다(String url) throws Exception {
    // given
    String body = "{\"loginId\":\"inv01\",\"password\":\"password1\"}";

    // when
    ResultActions result =
        mockMvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content(body));

    // then
    expectUnauthorized(result, "AUTH-003");
  }

  @ParameterizedTest
  @ValueSource(strings = {"/api/v1/mts/auth/login", "/api/v1/mts/auth/register"})
  void 로그인_회원가입_경로라도_POST가_아니면_토큰_없이_401_AUTH_003이다(String url) throws Exception {
    // given
    String path = url;

    // when
    ResultActions result = mockMvc.perform(get(path));

    // then
    expectUnauthorized(result, "AUTH-003");
  }

  private ResultActions getProtected(String authorization) throws Exception {
    return mockMvc.perform(get(PROTECTED_URL).header(HttpHeaders.AUTHORIZATION, authorization));
  }

  private static void expectUnauthorized(ResultActions result, String code) throws Exception {
    expectProblem(result, 401, code)
        .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"));
  }
}
