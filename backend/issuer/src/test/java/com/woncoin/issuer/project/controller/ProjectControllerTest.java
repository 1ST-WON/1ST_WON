package com.woncoin.issuer.project.controller;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.never;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.issuer.global.security.SecurityTestConfig;
import com.woncoin.issuer.global.security.TestTokens;
import com.woncoin.issuer.project.dto.CreateProjectRequest;
import com.woncoin.issuer.project.dto.ProjectDetailResponse;
import com.woncoin.issuer.project.dto.ProjectListResponse;
import com.woncoin.issuer.project.dto.ProjectRegistrationResponse;
import com.woncoin.issuer.project.dto.ProjectSearchCondition;
import com.woncoin.issuer.project.dto.ProjectSummaryResponse;
import com.woncoin.issuer.project.entity.ProjectStatus;
import com.woncoin.issuer.project.service.ProjectService;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

@WebMvcTest(controllers = ProjectController.class, properties = "jwt.secret=" + TestTokens.SECRET)
@Import(SecurityTestConfig.class)
class ProjectControllerTest {

  private static final String URL = "/api/v1/projects";
  private static final String KEY = "project-key-1";
  private static final String COMPANY_ID = "0b6a1a9e-2f4e-4c9b-9a51-3a3c2d1e0f11";
  private static final String PROJECT_ID = "5d1f6c2a-8b3e-4f7a-9c10-2e4b6a8d0f22";

  @Autowired private MockMvc mockMvc;

  @MockitoBean private ProjectService projectService;

  @Test
  void 정상_요청이면_201과_문자열_projectId와_DRAFT를_돌려준다() throws Exception {
    // given
    given(
            projectService.register(
                1L,
                KEY,
                new CreateProjectRequest(
                    UUID.fromString(COMPANY_ID), "WattON Biz", "요약", "외주 생산", "400000000")))
        .willReturn(new ProjectRegistrationResponse(PROJECT_ID, ProjectStatus.DRAFT));

    // when
    ResultActions result = register(validBody(), "Bearer " + TestTokens.valid());

    // then
    result
        .andExpect(status().isCreated())
        .andExpect(
            content()
                .json(
                    "{\"projectId\":\"" + PROJECT_ID + "\",\"status\":\"DRAFT\"}",
                    JsonCompareMode.STRICT));
  }

  @ParameterizedTest
  @MethodSource("boundaryBodies")
  void 길이_상한과_businessCost_경계값은_통과한다(String body, String businessCost) throws Exception {
    // given
    given(projectService.register(eq(1L), eq(KEY), any()))
        .willReturn(new ProjectRegistrationResponse(PROJECT_ID, ProjectStatus.DRAFT));
    ArgumentCaptor<CreateProjectRequest> captor =
        ArgumentCaptor.forClass(CreateProjectRequest.class);

    // when
    ResultActions result = register(body, "Bearer " + TestTokens.valid());

    // then
    result.andExpect(status().isCreated());
    then(projectService).should().register(eq(1L), eq(KEY), captor.capture());
    assertThat(captor.getValue().businessCost()).isEqualTo(businessCost);
  }

  static Stream<Arguments> boundaryBodies() {
    return Stream.of(
        Arguments.of(
            body(COMPANY_ID, "가".repeat(100), "가".repeat(2000), "가".repeat(2000), "\"1\""), "1"),
        Arguments.of(
            body(COMPANY_ID, "n", "s", "f", "\"9999999999999999999\""), "9999999999999999999"));
  }

  @ParameterizedTest
  @MethodSource("invalidBodies")
  void 입력이_규칙에_맞지_않으면_400_COMMON_001이고_서비스를_부르지_않는다(String body) throws Exception {
    // given
    String authorization = "Bearer " + TestTokens.valid();

    // when
    ResultActions result = register(body, authorization);

    // then
    expectProblem(result, 400, "COMMON-001");
    then(projectService).should(never()).register(anyLong(), anyString(), any());
  }

  static Stream<String> invalidBodies() {
    return Stream.of(
        "{\"name\":\"n\",\"summary\":\"s\",\"fundingPurpose\":\"f\",\"businessCost\":\"1\"}",
        body(null, "n", "s", "f", "\"1\""),
        "{\"companyId\":\"not-a-uuid\",\"name\":\"n\",\"summary\":\"s\",\"fundingPurpose\":\"f\",\"businessCost\":\"1\"}",
        "{\"companyId\":\""
            + COMPANY_ID
            + "\",\"summary\":\"s\",\"fundingPurpose\":\"f\",\"businessCost\":\"1\"}",
        body(COMPANY_ID, "", "s", "f", "\"1\""),
        body(COMPANY_ID, "   ", "s", "f", "\"1\""),
        body(COMPANY_ID, "가".repeat(101), "s", "f", "\"1\""),
        "{\"companyId\":\""
            + COMPANY_ID
            + "\",\"name\":\"n\",\"fundingPurpose\":\"f\",\"businessCost\":\"1\"}",
        body(COMPANY_ID, "n", "", "f", "\"1\""),
        body(COMPANY_ID, "n", "   ", "f", "\"1\""),
        body(COMPANY_ID, "n", "가".repeat(2001), "f", "\"1\""),
        "{\"companyId\":\""
            + COMPANY_ID
            + "\",\"name\":\"n\",\"summary\":\"s\",\"businessCost\":\"1\"}",
        body(COMPANY_ID, "n", "s", "", "\"1\""),
        body(COMPANY_ID, "n", "s", "   ", "\"1\""),
        body(COMPANY_ID, "n", "s", "가".repeat(2001), "\"1\""),
        "{\"companyId\":\""
            + COMPANY_ID
            + "\",\"name\":\"n\",\"summary\":\"s\",\"fundingPurpose\":\"f\"}",
        body(COMPANY_ID, "n", "s", "f", "null"),
        body(COMPANY_ID, "n", "s", "f", "\"\""),
        body(COMPANY_ID, "n", "s", "f", "\"0\""),
        body(COMPANY_ID, "n", "s", "f", "\"-1\""),
        body(COMPANY_ID, "n", "s", "f", "\"1.5\""),
        body(COMPANY_ID, "n", "s", "f", "\"1e3\""),
        body(COMPANY_ID, "n", "s", "f", "\"0100\""),
        body(COMPANY_ID, "n", "s", "f", "\" 1\""),
        body(COMPANY_ID, "n", "s", "f", "\"+1\""),
        body(COMPANY_ID, "n", "s", "f", "\"1,000\""),
        body(COMPANY_ID, "n", "s", "f", "\"１０００\""),
        body(COMPANY_ID, "n", "s", "f", "\"10000000000000000000\""),
        body(COMPANY_ID, "n", "s", "f", "1000"),
        body(COMPANY_ID, "n", "s", "f", "1000.0"),
        body(COMPANY_ID, "n", "s", "f", "true"),
        body(COMPANY_ID, "n", "s", "f", "[\"1\"]"),
        body(COMPANY_ID, "n", "s", "f", "{\"value\":\"1\"}"),
        "not-json");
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
                .content(validBody()));

    // then
    expectProblem(result, 415, "COMMON-002");
  }

  @Test
  void 토큰이_없으면_401_AUTH_003이고_서비스를_부르지_않는다() throws Exception {
    // given
    String body = validBody();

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
    then(projectService).should(never()).register(anyLong(), anyString(), any());
  }

  @ParameterizedTest
  @MethodSource("invalidTokens")
  void 위조_형식_오류_토큰이면_401_AUTH_004다(String token) throws Exception {
    // given
    String authorization = "Bearer " + token;

    // when
    ResultActions result = register(validBody(), authorization);

    // then
    expectProblem(result, 401, "AUTH-004");
    then(projectService).should(never()).register(anyLong(), anyString(), any());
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
    ResultActions result = register(validBody(), authorization);

    // then
    expectProblem(result, 401, "AUTH-005");
    then(projectService).should(never()).register(anyLong(), anyString(), any());
  }

  @ParameterizedTest
  @ValueSource(strings = {"broker", "mts"})
  void aud가_다른_서비스인_토큰이면_401_AUTH_004다(String audience) throws Exception {
    // given
    String token =
        TestTokens.hs256(TestTokens.validClaims().audience(audience).build(), TestTokens.SECRET);

    // when
    ResultActions result = register(validBody(), "Bearer " + token);

    // then
    expectProblem(result, 401, "AUTH-004");
    then(projectService).should(never()).register(anyLong(), anyString(), any());
  }

  @Test
  void 목록_조회_파라미터가_없으면_page_0_size_20_status_없음으로_서비스를_부른다() throws Exception {
    // given
    given(projectService.list(eq(1L), any()))
        .willReturn(new ProjectListResponse(List.of(), 0, 20, 0));

    // when
    ResultActions result = authorized(get(URL));

    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"items\":[],\"page\":0,\"size\":20,\"totalCount\":0}",
                    JsonCompareMode.STRICT));
    expectCondition(null, 0, 20);
  }

  @ParameterizedTest
  @ValueSource(strings = {"1", "100"})
  void 목록_조회_size_경계값은_통과한다(String size) throws Exception {
    // given
    given(projectService.list(eq(1L), any()))
        .willReturn(new ProjectListResponse(List.of(), 0, 1, 0));

    // when
    ResultActions result = authorized(get(URL).param("size", size));

    // then
    result.andExpect(status().isOk());
    expectCondition(null, 0, Integer.parseInt(size));
  }

  @Test
  void 목록_조회_status는_ProjectStatus로_서비스에_넘긴다() throws Exception {
    // given
    given(projectService.list(eq(1L), any()))
        .willReturn(new ProjectListResponse(List.of(), 1, 5, 0));

    // when
    ResultActions result =
        authorized(get(URL).param("status", "APPROVED").param("page", "1").param("size", "5"));

    // then
    result.andExpect(status().isOk());
    expectCondition(ProjectStatus.APPROVED, 1, 5);
  }

  @Test
  void 목록_항목의_없는_offeringId와_securityId는_null로_내려간다() throws Exception {
    // given
    given(projectService.list(eq(1L), any()))
        .willReturn(
            new ProjectListResponse(
                List.of(
                    new ProjectSummaryResponse(
                        PROJECT_ID, "WattON Biz", ProjectStatus.DRAFT, null, null)),
                0,
                20,
                1));

    // when
    ResultActions result = authorized(get(URL));

    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"items\":[{\"projectId\":\""
                        + PROJECT_ID
                        + "\",\"name\":\"WattON Biz\",\"status\":\"DRAFT\""
                        + ",\"offeringId\":null,\"securityId\":null}]"
                        + ",\"page\":0,\"size\":20,\"totalCount\":1}",
                    JsonCompareMode.STRICT));
  }

  @ParameterizedTest
  @MethodSource("invalidListParams")
  void 목록_조회_파라미터가_규칙에_맞지_않으면_400_COMMON_001이고_서비스를_부르지_않는다(String name, String value)
      throws Exception {
    // given
    MockHttpServletRequestBuilder request = get(URL).param(name, value);

    // when
    ResultActions result = authorized(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    then(projectService).should(never()).list(anyLong(), any());
  }

  static Stream<Arguments> invalidListParams() {
    return Stream.of(
        Arguments.of("page", "-1"),
        Arguments.of("page", "abc"),
        Arguments.of("size", "0"),
        Arguments.of("size", "101"),
        Arguments.of("size", "abc"),
        Arguments.of("status", "FOO"),
        Arguments.of("status", "draft"),
        Arguments.of("status", " DRAFT"),
        Arguments.of("status", "DRAFT "),
        Arguments.of("status", " "),
        Arguments.of("page", " 1"),
        Arguments.of("page", "1 "),
        Arguments.of("page", "+1"),
        Arguments.of("size", " 1"),
        Arguments.of("size", "1 "));
  }

  @Test
  void 목록_조회_page와_size의_곱이_int_범위를_넘으면_400_COMMON_001이고_서비스를_부르지_않는다() throws Exception {
    // given
    MockHttpServletRequestBuilder request =
        get(URL).param("page", "2147483647").param("size", "100");

    // when
    ResultActions result = authorized(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    then(projectService).should(never()).list(anyLong(), any());
  }

  @Test
  void 상세_조회는_추가_필드와_문자열_businessCost와_null_연결_ID를_돌려준다() throws Exception {
    // given
    given(projectService.detail(1L, UUID.fromString(PROJECT_ID)))
        .willReturn(
            new ProjectDetailResponse(
                PROJECT_ID,
                COMPANY_ID,
                "WattON Biz",
                "요약",
                "외주 생산",
                "9999999999999999999",
                ProjectStatus.DRAFT,
                null,
                null,
                null));

    // when
    ResultActions result = authorized(get(URL + "/" + PROJECT_ID));

    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"projectId\":\""
                        + PROJECT_ID
                        + "\",\"companyId\":\""
                        + COMPANY_ID
                        + "\",\"name\":\"WattON Biz\",\"summary\":\"요약\""
                        + ",\"fundingPurpose\":\"외주 생산\",\"businessCost\":\"9999999999999999999\""
                        + ",\"status\":\"DRAFT\",\"offeringId\":null,\"securityId\":null"
                        + ",\"issuanceApplicationId\":null}",
                    JsonCompareMode.STRICT));
  }

  @Test
  void 상세_조회_id가_UUID가_아니면_400_COMMON_001이고_서비스를_부르지_않는다() throws Exception {
    // given
    String url = URL + "/not-a-uuid";

    // when
    ResultActions result = authorized(get(url));

    // then
    expectProblem(result, 400, "COMMON-001");
    then(projectService).should(never()).detail(anyLong(), any());
  }

  @ParameterizedTest
  @ValueSource(strings = {URL, URL + "/" + PROJECT_ID})
  void 조회에_토큰이_없으면_401_AUTH_003이고_서비스를_부르지_않는다(String url) throws Exception {
    // given
    MockHttpServletRequestBuilder request = get(url);

    // when
    ResultActions result = mockMvc.perform(request);

    // then
    expectProblem(result, 401, "AUTH-003")
        .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"));
    then(projectService).should(never()).list(anyLong(), any());
    then(projectService).should(never()).detail(anyLong(), any());
  }

  @Test
  void 목록_조건을_헤더로만_보내면_무시하고_기본값과_필터_없음으로_부른다() throws Exception {
    // given
    given(projectService.list(eq(1L), any()))
        .willReturn(new ProjectListResponse(List.of(), 0, 20, 0));

    // when
    ResultActions result =
        authorized(get(URL).header("page", "1").header("size", "5").header("status", "APPROVED"));

    // then
    result.andExpect(status().isOk());
    expectCondition(null, 0, 20);
  }

  @Test
  void 목록_조건이_빈_값이면_지정하지_않은_것과_같다() throws Exception {
    // given
    given(projectService.list(eq(1L), any()))
        .willReturn(new ProjectListResponse(List.of(), 0, 20, 0));

    // when
    ResultActions result =
        authorized(get(URL).param("page", "").param("size", "").param("status", ""));

    // then
    result.andExpect(status().isOk());
    expectCondition(null, 0, 20);
  }

  @ParameterizedTest
  @MethodSource("duplicatedListParams")
  void 목록_조건이_같은_이름으로_두_번_오면_400_COMMON_001이고_서비스를_부르지_않는다(String name, String first, String second)
      throws Exception {
    // given
    MockHttpServletRequestBuilder request = get(URL).param(name, first, second);

    // when
    ResultActions result = authorized(request);

    // then
    expectProblem(result, 400, "COMMON-001");
    then(projectService).should(never()).list(anyLong(), any());
  }

  static Stream<Arguments> duplicatedListParams() {
    return Stream.of(
        Arguments.of("status", "APPROVED", "FOO"),
        Arguments.of("status", "APPROVED", "APPROVED"),
        Arguments.of("page", "0", "1"),
        Arguments.of("size", "5", "7"),
        Arguments.of("size", "", ""));
  }

  private void expectCondition(ProjectStatus status, int page, int size) {
    ArgumentCaptor<ProjectSearchCondition> captor =
        ArgumentCaptor.forClass(ProjectSearchCondition.class);
    then(projectService).should().list(eq(1L), captor.capture());
    assertThat(captor.getValue().statusFilter()).isEqualTo(status);
    assertThat(captor.getValue().pageNumber()).isEqualTo(page);
    assertThat(captor.getValue().pageSize()).isEqualTo(size);
  }

  private ResultActions authorized(MockHttpServletRequestBuilder request) throws Exception {
    return mockMvc.perform(
        request.header(HttpHeaders.AUTHORIZATION, "Bearer " + TestTokens.valid()));
  }

  private ResultActions register(String body, String authorization) throws Exception {
    return mockMvc.perform(
        post(URL)
            .header(HttpHeaders.AUTHORIZATION, authorization)
            .header("Idempotency-Key", KEY)
            .contentType(MediaType.APPLICATION_JSON)
            .content(body));
  }

  private static String validBody() {
    return body(COMPANY_ID, "WattON Biz", "요약", "외주 생산", "\"400000000\"");
  }

  private static String body(
      String companyId, String name, String summary, String fundingPurpose, String businessCost) {
    String company = companyId == null ? "null" : "\"" + companyId + "\"";
    return "{\"companyId\":"
        + company
        + ",\"name\":\""
        + name
        + "\",\"summary\":\""
        + summary
        + "\",\"fundingPurpose\":\""
        + fundingPurpose
        + "\",\"businessCost\":"
        + businessCost
        + "}";
  }
}
