package com.woncoin.issuer.company.controller;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.never;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.issuer.company.dto.CompanyRegistrationResponse;
import com.woncoin.issuer.company.dto.CreateCompanyRequest;
import com.woncoin.issuer.company.entity.CompanyStatus;
import com.woncoin.issuer.company.service.CompanyService;
import com.woncoin.issuer.global.security.SecurityTestConfig;
import com.woncoin.issuer.global.security.TestTokens;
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
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

@WebMvcTest(controllers = CompanyController.class, properties = "jwt.secret=" + TestTokens.SECRET)
@Import(SecurityTestConfig.class)
class CompanyControllerTest {

  private static final String URL = "/api/v1/companies";
  private static final String KEY = "company-key-1";
  private static final String VALID_BODY =
      "{\"businessNumber\":\"1234567890\",\"name\":\"원코인\",\"representativeName\":\"홍길동\",\"managerName\":\"김담당\",\"managerPhone\":\"010-1234-5678\"}";
  private static final String COMPANY_ID = "0b6a1a9e-2f4e-4c9b-9a51-3a3c2d1e0f11";

  @Autowired private MockMvc mockMvc;

  @MockitoBean private CompanyService companyService;

  @Test
  void 정상_요청이면_201과_문자열_companyId와_PENDING을_돌려준다() throws Exception {
    // given
    given(
            companyService.register(
                1L,
                KEY,
                new CreateCompanyRequest("1234567890", "원코인", "홍길동", "김담당", "010-1234-5678")))
        .willReturn(new CompanyRegistrationResponse(COMPANY_ID, CompanyStatus.PENDING));

    // when
    ResultActions result = register(VALID_BODY, "Bearer " + TestTokens.valid());

    // then
    result
        .andExpect(status().isCreated())
        .andExpect(
            content()
                .json(
                    "{\"companyId\":\"" + COMPANY_ID + "\",\"status\":\"PENDING\"}",
                    JsonCompareMode.STRICT));
  }

  @Test
  void name이_100자면_통과한다() throws Exception {
    // given
    String name = "가".repeat(100);
    given(
            companyService.register(
                1L,
                KEY,
                new CreateCompanyRequest("1234567890", name, "홍길동", "김담당", "010-1234-5678")))
        .willReturn(new CompanyRegistrationResponse(COMPANY_ID, CompanyStatus.PENDING));

    // when
    ResultActions result = register(body("1234567890", name), "Bearer " + TestTokens.valid());

    // then
    result.andExpect(status().isCreated());
  }

  @ParameterizedTest
  @MethodSource("invalidBodies")
  void businessNumber나_name이_규칙에_맞지_않으면_400_COMMON_001이다(String body) throws Exception {
    // given
    String authorization = "Bearer " + TestTokens.valid();

    // when
    ResultActions result = register(body, authorization);

    // then
    expectProblem(result, 400, "COMMON-001");
    then(companyService).should(never()).register(anyLong(), anyString(), any());
  }

  static Stream<String> invalidBodies() {
    return Stream.of(
        "{\"name\":\"원코인\"}",
        body("", "원코인"),
        body("          ", "원코인"),
        body("123456789", "원코인"),
        body("12345678901", "원코인"),
        body("123-45-67890", "원코인"),
        body("12345678a0", "원코인"),
        body("１２３４５６７８９０", "원코인"),
        "{\"businessNumber\":\"1234567890\"}",
        body("1234567890", ""),
        body("1234567890", "   "),
        body("1234567890", "가".repeat(101)),
        withContact("", "김담당", "010-1234-5678"),
        withContact("   ", "김담당", "010-1234-5678"),
        withContact("가".repeat(51), "김담당", "010-1234-5678"),
        withContact("홍\\u0000길동", "김담당", "010-1234-5678"),
        withContact("홍길동", "", "010-1234-5678"),
        withContact("홍길동", "가".repeat(51), "010-1234-5678"),
        withContact("홍길동", "김담당", ""),
        withContact("홍길동", "김담당", "01012"),
        withContact("홍길동", "김담당", "0".repeat(14)),
        withContact("홍길동", "김담당", "010 1234 5678"),
        withContact("홍길동", "김담당", "+82-10-1234"),
        "{\"businessNumber\":\"1234567890\",\"name\":\"원코인\"}",
        "not-json");
  }

  @Test
  void 연락처가_숫자와_하이픈_9자나_13자면_통과한다() throws Exception {
    // given
    given(companyService.register(anyLong(), anyString(), any()))
        .willReturn(new CompanyRegistrationResponse(COMPANY_ID, CompanyStatus.PENDING));

    // when
    ResultActions nine =
        register(withContact("홍길동", "김담당", "012345678"), "Bearer " + TestTokens.valid());
    ResultActions thirteen =
        register(withContact("홍길동", "김담당", "010-1234-5678"), "Bearer " + TestTokens.valid());

    // then
    nine.andExpect(status().isCreated());
    thirteen.andExpect(status().isCreated());
  }

  private static String withContact(String representative, String manager, String phone) {
    return "{\"businessNumber\":\"1234567890\",\"name\":\"원코인\",\"representativeName\":\""
        + representative
        + "\",\"managerName\":\""
        + manager
        + "\",\"managerPhone\":\""
        + phone
        + "\"}";
  }

  @Test
  void Content_Type이_JSON이_아니면_415_COMMON_002다() throws Exception {
    // given
    String authorization = "Bearer " + TestTokens.valid();

    // when
    ResultActions result =
        mockMvc.perform(
            post(URL)
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .header("Idempotency-Key", KEY)
                .contentType(MediaType.TEXT_PLAIN)
                .content(VALID_BODY));

    // then
    expectProblem(result, 415, "COMMON-002");
  }

  @Test
  void 토큰이_없으면_401_AUTH_003이고_서비스를_부르지_않는다() throws Exception {
    // given
    String body = VALID_BODY;

    // when
    ResultActions result =
        mockMvc.perform(
            post(URL)
                .header("Idempotency-Key", KEY)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));

    // then
    expectProblem(result, 401, "AUTH-003")
        .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"));
    then(companyService).should(never()).register(anyLong(), anyString(), any());
  }

  @ParameterizedTest
  @MethodSource("invalidTokens")
  void 위조_형식_오류_토큰이면_401_AUTH_004다(String token) throws Exception {
    // given
    String authorization = "Bearer " + token;

    // when
    ResultActions result = register(VALID_BODY, authorization);

    // then
    expectProblem(result, 401, "AUTH-004");
    then(companyService).should(never()).register(anyLong(), anyString(), any());
  }

  static Stream<String> invalidTokens() {
    return Stream.of(
        TestTokens.hs256(TestTokens.validClaims().build(), TestTokens.OTHER_SECRET),
        TestTokens.unsigned(TestTokens.validClaims().build()),
        "not-a-jwt");
  }

  @Test
  void 만료된_토큰이면_401_AUTH_005다() throws Exception {
    // given
    String authorization = "Bearer " + TestTokens.expiredBy(Duration.ofSeconds(1));

    // when
    ResultActions result = register(VALID_BODY, authorization);

    // then
    expectProblem(result, 401, "AUTH-005");
    then(companyService).should(never()).register(anyLong(), anyString(), any());
  }

  @ParameterizedTest
  @ValueSource(strings = {"broker", "mts"})
  void aud가_다른_서비스인_토큰이면_401_AUTH_004다(String audience) throws Exception {
    // given
    String token =
        TestTokens.hs256(TestTokens.validClaims().audience(audience).build(), TestTokens.SECRET);

    // when
    ResultActions result = register(VALID_BODY, "Bearer " + token);

    // then
    expectProblem(result, 401, "AUTH-004");
    then(companyService).should(never()).register(anyLong(), anyString(), any());
  }

  private ResultActions register(String body, String authorization) throws Exception {
    return mockMvc.perform(
        post(URL)
            .header(HttpHeaders.AUTHORIZATION, authorization)
            .header("Idempotency-Key", KEY)
            .contentType(MediaType.APPLICATION_JSON)
            .content(body));
  }

  private static String body(String businessNumber, String name) {
    return "{\"businessNumber\":\""
        + businessNumber
        + "\",\"name\":\""
        + name
        + "\",\"representativeName\":\"홍길동\",\"managerName\":\"김담당\",\"managerPhone\":\"010-1234-5678\"}";
  }
}
