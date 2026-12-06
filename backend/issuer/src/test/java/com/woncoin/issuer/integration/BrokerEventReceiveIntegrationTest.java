package com.woncoin.issuer.integration;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.issuer.global.security.TestTokens;
import com.woncoin.issuer.global.support.IntegrationTestSupport;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

class BrokerEventReceiveIntegrationTest extends IntegrationTestSupport {

  private static final String URL = "/api/v1/internal/broker/events";
  private static final String DECIDED = "COMPANY_REGISTRATION_DECIDED";
  private static final String REVIEW_CHANGED = "PROJECT_REVIEW_STATUS_CHANGED";
  private static final String LINKED = "PROJECT_OFFERING_LINKED";
  private static final String ISSUED = "PROJECT_SECURITY_ISSUED";
  private static final Instant REQUESTED_AT = Instant.parse("2026-12-01T00:00:00.123456Z");
  private static final UUID FIXED_COMPANY = UUID.fromString("00000000-0000-4000-8000-00000000c0de");

  @Autowired private MockMvc mockMvc;

  @Test
  void 서비스_토큰으로만_기업_상태를_조회한다() throws Exception {
    // given
    UUID company = createCompany("PENDING", REQUESTED_AT, null);
    String path = "/api/v1/internal/broker/company-registrations";

    // when
    var anonymous = mockMvc.perform(get(path));
    var list =
        mockMvc.perform(
            get(path)
                .param("status", "PENDING")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + BROKER_EVENT_TOKEN));
    var detail =
        mockMvc.perform(
            get(path + "/{id}", company)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + BROKER_EVENT_TOKEN));

    // then
    anonymous.andExpect(status().isUnauthorized());
    list.andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].companyId").value(company.toString()));
    detail
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.updatedAt").value(REQUESTED_AT.toString()))
        .andExpect(jsonPath("$.businessNumber").isString())
        .andExpect(jsonPath("$.documents").isEmpty());
  }

  @Test
  void 서비스_토큰으로_사업_원본을_조회한다() throws Exception {
    // given
    UUID project = createProject("SUBMITTED", UUID.randomUUID());
    String path = "/api/v1/internal/broker/projects/{id}";
    String token = "Bearer " + BROKER_EVENT_TOKEN;

    // when
    var unauthorized = mockMvc.perform(get(path, project));
    var missing =
        mockMvc.perform(get(path, UUID.randomUUID()).header(HttpHeaders.AUTHORIZATION, token));
    var detail = mockMvc.perform(get(path, project).header(HttpHeaders.AUTHORIZATION, token));
    var names =
        mockMvc.perform(
            get("/api/v1/internal/broker/projects")
                .param("ids", project.toString(), UUID.randomUUID().toString())
                .header(HttpHeaders.AUTHORIZATION, token));

    // then
    unauthorized.andExpect(status().isUnauthorized());
    missing.andExpect(status().isNotFound());
    detail
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.projectId").value(project.toString()))
        .andExpect(jsonPath("$.summary").value("요약"))
        .andExpect(jsonPath("$.fundingPurpose").value("목적"))
        .andExpect(jsonPath("$.businessCost", org.hamcrest.Matchers.is("1")));
    names
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items.length()").value(1))
        .andExpect(jsonPath("$.items[0].projectId").value(project.toString()))
        .andExpect(jsonPath("$.items[0].projectName").value("A"))
        .andExpect(jsonPath("$.items[0].companyName").isString());
  }

  @Test
  void 승인_결과를_받으면_기업이_APPROVED가_되고_사유는_비며_변경_시각이_바뀐다() throws Exception {
    // given
    UUID company = createCompany("PENDING", REQUESTED_AT, "이전 반려 사유");
    UUID eventId = UUID.randomUUID();
    Instant before = Instant.now().truncatedTo(ChronoUnit.MICROS);

    // when
    ResultActions result = receive(decided(eventId, company, "APPROVED", null, REQUESTED_AT));

    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"eventId\":\"" + eventId + "\",\"outcome\":\"APPLIED\"}",
                    JsonCompareMode.STRICT));
    Map<String, Object> row = company(company);
    assertThat(row).containsEntry("status", "APPROVED").containsEntry("review_reason", null);
    assertThat(((Timestamp) row.get("status_changed_at")).toInstant()).isAfterOrEqualTo(before);
    assertThat(inboxCount()).isEqualTo(1);
    assertThat(inbox(eventId)).isEqualTo("broker");
  }

  @Test
  void 반려_결과를_받으면_기업이_REJECTED가_되고_사유가_저장된다() throws Exception {
    // given
    UUID company = createCompany("PENDING", REQUESTED_AT, null);

    // when
    ResultActions result =
        receive(decided(UUID.randomUUID(), company, "REJECTED", "재무제표 누락", REQUESTED_AT));

    // then
    result.andExpect(status().isOk());
    assertThat(company(company))
        .containsEntry("status", "REJECTED")
        .containsEntry("review_reason", "재무제표 누락");
  }

  @Test
  void 같은_eventId가_두_번_오면_두_번째는_DUPLICATE이고_아무것도_바꾸지_않는다() throws Exception {
    // given
    UUID company = createCompany("PENDING", REQUESTED_AT, null);
    UUID eventId = UUID.randomUUID();
    String event = decided(eventId, company, "REJECTED", "재무제표 누락", REQUESTED_AT);
    receive(event).andExpect(status().isOk());
    Object changedAt = company(company).get("status_changed_at");

    // when
    ResultActions result = receive(event);

    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"eventId\":\"" + eventId + "\",\"outcome\":\"DUPLICATE\"}",
                    JsonCompareMode.STRICT));
    assertThat(company(company))
        .containsEntry("status", "REJECTED")
        .containsEntry("status_changed_at", changedAt);
    assertThat(inboxCount()).isEqualTo(1);
  }

  @Test
  void 재신청_전_요청에_대한_낡은_결과는_inbox에만_남고_기업은_그대로다() throws Exception {
    // given
    Instant reapplied = Instant.parse("2026-12-02T00:00:00.654321Z");
    UUID company = createCompany("PENDING", reapplied, null);

    // when
    ResultActions result =
        receive(decided(UUID.randomUUID(), company, "REJECTED", "옛 반려", REQUESTED_AT));

    // then
    result.andExpect(status().isOk());
    assertThat(body(result)).contains("\"outcome\":\"IGNORED\"");
    assertThat(company(company))
        .containsEntry("status", "PENDING")
        .containsEntry("review_reason", null)
        .containsEntry("status_changed_at", Timestamp.from(reapplied));
    assertThat(inboxCount()).isEqualTo(1);
  }

  @ParameterizedTest
  @ValueSource(strings = {"APPROVED", "REJECTED"})
  void 이미_결정된_기업에_온_결과는_무시한다(String current) throws Exception {
    // given
    UUID company = createCompany(current, REQUESTED_AT, null);

    // when
    ResultActions result =
        receive(decided(UUID.randomUUID(), company, "REJECTED", "다른 사유", REQUESTED_AT));

    // then
    result.andExpect(status().isOk());
    assertThat(body(result)).contains("\"outcome\":\"IGNORED\"");
    assertThat(company(company))
        .containsEntry("status", current)
        .containsEntry("review_reason", null);
  }

  @Test
  void 없는_기업에_온_결과는_inbox에만_남긴다() throws Exception {
    // given
    UUID missing = UUID.randomUUID();

    // when
    ResultActions result =
        receive(decided(UUID.randomUUID(), missing, "APPROVED", null, REQUESTED_AT));

    // then
    result.andExpect(status().isOk());
    assertThat(body(result)).contains("\"outcome\":\"IGNORED\"");
    assertThat(inboxCount()).isEqualTo(1);
  }

  @Test
  void 사업_심사_상태가_바뀌면_사업_상태에_반영된다() throws Exception {
    // given
    UUID review = UUID.randomUUID();
    UUID project = createProject("SUBMITTED", review);

    // when
    ResultActions result =
        receive(reviewChanged(UUID.randomUUID(), project, review, "UNDER_REVIEW", null));

    // then
    result.andExpect(status().isOk());
    assertThat(body(result)).contains("\"outcome\":\"APPLIED\"");
    assertThat(projectStatus(project)).isEqualTo("UNDER_REVIEW");
  }

  @ParameterizedTest
  @MethodSource("allowedTransitions")
  void 허용된_심사_상태_전이는_반영된다(String from, String to) throws Exception {
    // given
    UUID review = UUID.randomUUID();
    UUID project = createProject(from, review);

    // when
    ResultActions result = receive(reviewChanged(UUID.randomUUID(), project, review, to, "사유"));

    // then
    result.andExpect(status().isOk());
    assertThat(projectStatus(project)).isEqualTo(to);
  }

  static Stream<Arguments> allowedTransitions() {
    return Stream.of(
        Arguments.of("SUBMITTED", "UNDER_REVIEW"),
        Arguments.of("SUBMITTED", "SUPPLEMENT_REQUIRED"),
        Arguments.of("SUBMITTED", "APPROVED"),
        Arguments.of("SUBMITTED", "REJECTED"),
        Arguments.of("UNDER_REVIEW", "SUPPLEMENT_REQUIRED"),
        Arguments.of("UNDER_REVIEW", "APPROVED"),
        Arguments.of("UNDER_REVIEW", "REJECTED"));
  }

  @Test
  void 승인_뒤에_늦게_온_심사_중_통보는_무시하고_승인을_유지한다() throws Exception {
    // given
    UUID review = UUID.randomUUID();
    UUID project = createProject("SUBMITTED", review);
    receive(reviewChanged(UUID.randomUUID(), project, review, "2", "APPROVED", null))
        .andExpect(status().isOk());

    // when
    ResultActions result =
        receive(reviewChanged(UUID.randomUUID(), project, review, "1", "UNDER_REVIEW", null));

    // then
    result.andExpect(status().isOk());
    assertThat(body(result)).contains("\"outcome\":\"IGNORED\"");
    assertThat(projectStatus(project)).isEqualTo("APPROVED");
    assertThat(inboxCount()).isEqualTo(2);
  }

  @ParameterizedTest
  @MethodSource("forbiddenTransitions")
  void 허용되지_않는_전이는_무시한다(String from, String to) throws Exception {
    // given
    UUID review = UUID.randomUUID();
    UUID project = createProject(from, review);

    // when
    ResultActions result = receive(reviewChanged(UUID.randomUUID(), project, review, to, null));

    // then
    result.andExpect(status().isOk());
    assertThat(body(result)).contains("\"outcome\":\"IGNORED\"");
    assertThat(projectStatus(project)).isEqualTo(from);
  }

  static Stream<Arguments> forbiddenTransitions() {
    return Stream.of(
        Arguments.of("DRAFT", "UNDER_REVIEW"),
        Arguments.of("UNDER_REVIEW", "UNDER_REVIEW"),
        Arguments.of("SUPPLEMENT_REQUIRED", "UNDER_REVIEW"),
        Arguments.of("SUPPLEMENT_REQUIRED", "APPROVED"),
        Arguments.of("APPROVED", "REJECTED"),
        Arguments.of("REJECTED", "APPROVED"));
  }

  @Test
  void 반영하면_마지막_순번이_편지의_sequence로_바뀐다() throws Exception {
    // given
    UUID review = UUID.randomUUID();
    UUID project = createProject("SUBMITTED", review, 1);

    // when
    ResultActions result =
        receive(reviewChanged(UUID.randomUUID(), project, review, "3", "UNDER_REVIEW", null));

    // then
    result.andExpect(status().isOk());
    assertThat(body(result)).contains("\"outcome\":\"APPLIED\"");
    assertThat(projectStatus(project)).isEqualTo("UNDER_REVIEW");
    assertThat(projectSequence(project)).isEqualTo(3);
  }

  @Test
  void 보완_제출_뒤에_늦게_온_보완_요청은_순번이_지나_반영하지_않는다() throws Exception {
    // given
    UUID review = UUID.randomUUID();
    UUID project = createProject("SUBMITTED", review);
    receive(reviewChanged(UUID.randomUUID(), project, review, "1", "UNDER_REVIEW", null))
        .andExpect(status().isOk());
    receive(reviewChanged(UUID.randomUUID(), project, review, "2", "SUPPLEMENT_REQUIRED", "누락"))
        .andExpect(status().isOk());
    ADMIN_JDBC.update("UPDATE issuer.projects SET status = 'SUBMITTED' WHERE id = ?", project);

    // when
    ResultActions late =
        receive(
            reviewChanged(UUID.randomUUID(), project, review, "2", "SUPPLEMENT_REQUIRED", "누락"));
    ResultActions next =
        receive(reviewChanged(UUID.randomUUID(), project, review, "3", "UNDER_REVIEW", null));

    // then
    late.andExpect(status().isOk());
    assertThat(body(late)).contains("\"outcome\":\"IGNORED\"");
    next.andExpect(status().isOk());
    assertThat(body(next)).contains("\"outcome\":\"APPLIED\"");
    assertThat(projectStatus(project)).isEqualTo("UNDER_REVIEW");
    assertThat(projectSequence(project)).isEqualTo(3);
    assertThat(inboxCount()).isEqualTo(4);
  }

  @Test
  void 전이는_허용되어도_지금보다_낮은_sequence면_무시한다() throws Exception {
    // given
    UUID review = UUID.randomUUID();
    UUID project = createProject("SUBMITTED", review, 3);

    // when
    ResultActions result =
        receive(reviewChanged(UUID.randomUUID(), project, review, "2", "UNDER_REVIEW", null));

    // then
    result.andExpect(status().isOk());
    assertThat(body(result)).contains("\"outcome\":\"IGNORED\"");
    assertThat(projectStatus(project)).isEqualTo("SUBMITTED");
    assertThat(projectSequence(project)).isEqualTo(3);
    assertThat(inboxCount()).isEqualTo(1);
  }

  @Test
  void long_최댓값_sequence는_받는다() throws Exception {
    // given
    UUID review = UUID.randomUUID();
    UUID project = createProject("SUBMITTED", review);

    // when
    ResultActions result =
        receive(
            reviewChanged(
                UUID.randomUUID(),
                project,
                review,
                String.valueOf(Long.MAX_VALUE),
                "APPROVED",
                null));

    // then
    result.andExpect(status().isOk());
    assertThat(body(result)).contains("\"outcome\":\"APPLIED\"");
    assertThat(projectSequence(project)).isEqualTo(Long.MAX_VALUE);
  }

  @Test
  void 같은_sequence를_다른_eventId로_다시_보내면_무시한다() throws Exception {
    // given
    UUID review = UUID.randomUUID();
    UUID project = createProject("SUBMITTED", review);
    receive(reviewChanged(UUID.randomUUID(), project, review, "1", "UNDER_REVIEW", null))
        .andExpect(status().isOk());

    // when
    ResultActions result =
        receive(reviewChanged(UUID.randomUUID(), project, review, "1", "APPROVED", null));

    // then
    result.andExpect(status().isOk());
    assertThat(body(result)).contains("\"outcome\":\"IGNORED\"");
    assertThat(projectStatus(project)).isEqualTo("UNDER_REVIEW");
    assertThat(projectSequence(project)).isEqualTo(1);
    assertThat(inboxCount()).isEqualTo(2);
  }

  @ParameterizedTest
  @NullSource
  @ValueSource(
      strings = {
        "0",
        "-1",
        "null",
        "\"abc\"",
        "1.5",
        "\"1\"",
        "1e0",
        "1.0",
        "9223372036854775808",
        "true"
      })
  void sequence가_없거나_long_범위의_JSON_정수가_아니면_400_COMMON_001이고_inbox에_남지_않는다(String sequence)
      throws Exception {
    // given
    UUID review = UUID.randomUUID();
    UUID project = createProject("SUBMITTED", review);

    // when
    ResultActions result =
        receive(reviewChanged(UUID.randomUUID(), project, review, sequence, "APPROVED", null));

    // then
    expectProblem(result, 400, "COMMON-001");
    assertThat(inboxCount()).isZero();
    assertThat(projectStatus(project)).isEqualTo("SUBMITTED");
    assertThat(projectSequence(project)).isZero();
  }

  @Test
  void 지금_심사가_아닌_reviewId의_통보는_무시한다() throws Exception {
    // given
    UUID project = createProject("SUBMITTED", UUID.randomUUID());

    // when
    ResultActions result =
        receive(reviewChanged(UUID.randomUUID(), project, UUID.randomUUID(), "APPROVED", null));

    // then
    result.andExpect(status().isOk());
    assertThat(body(result)).contains("\"outcome\":\"IGNORED\"");
    assertThat(projectStatus(project)).isEqualTo("SUBMITTED");
  }

  @Test
  void 모르는_eventType이면_400_COMMON_001이고_inbox에_남지_않는다() throws Exception {
    // given
    String event =
        envelope(UUID.randomUUID().toString(), "OFFERING_OPENED", "x", "{\"offeringId\":\"x\"}");

    // when
    ResultActions result = receive(event);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertThat(inboxCount()).isZero();
  }

  @ParameterizedTest
  @MethodSource("malformedEvents")
  void 봉투나_내용_형식이_틀리면_400_COMMON_001이고_inbox와_기업이_그대로다(String event) throws Exception {
    // given
    createCompany(FIXED_COMPANY, "PENDING", REQUESTED_AT, null);

    // when
    ResultActions result = receive(event);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertThat(inboxCount()).isZero();
    assertThat(company(FIXED_COMPANY)).containsEntry("status", "PENDING");
  }

  static Stream<String> malformedEvents() {
    String id = UUID.randomUUID().toString();
    String company = FIXED_COMPANY.toString();
    String approved =
        "{\"companyId\":\""
            + company
            + "\",\"decision\":\"APPROVED\",\"decidedAt\":\"2026-12-03T00:00:00Z\","
            + "\"requestedAt\":\""
            + REQUESTED_AT
            + "\"}";
    return Stream.of(
        "{}",
        "[]",
        "not-json",
        envelope("not-a-uuid", DECIDED, company, approved),
        envelope(null, DECIDED, company, approved),
        envelope(id, null, company, approved),
        envelope(id, DECIDED, null, approved),
        envelope(id, DECIDED, company, null),
        envelope(id, DECIDED, company, "\"text\""),
        envelope(id, DECIDED, UUID.randomUUID().toString(), approved),
        envelope(id, DECIDED, company, approved.replace("APPROVED", "PENDING")),
        envelope(
            id, DECIDED, company, approved.replace("\"decidedAt\":\"2026-12-03T00:00:00Z\",", "")),
        envelope(id, DECIDED, company, approved.replace(REQUESTED_AT.toString(), "어제")),
        envelope(id, DECIDED, "not-a-uuid", approved.replace(company, "not-a-uuid")),
        decided(UUID.fromString(id), FIXED_COMPANY, "REJECTED", null, REQUESTED_AT),
        decided(UUID.fromString(id), FIXED_COMPANY, "REJECTED", "  ", REQUESTED_AT),
        envelope(
            id,
            REVIEW_CHANGED,
            company,
            "{\"reviewId\":\""
                + id
                + "\",\"projectId\":\""
                + company
                + "\",\"sequence\":1,\"status\":\"SUBMITTED\",\"changedAt\":\"2026-12-03T00:00:00Z\"}"));
  }

  @Test
  void 반려인데_사유가_없으면_400_COMMON_001이다() throws Exception {
    // given
    UUID company = createCompany("PENDING", REQUESTED_AT, null);

    // when
    ResultActions result =
        receive(decided(UUID.randomUUID(), company, "REJECTED", null, REQUESTED_AT));

    // then
    expectProblem(result, 400, "COMMON-001");
    assertThat(inboxCount()).isZero();
    assertThat(company(company)).containsEntry("status", "PENDING");
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "",
        "Bearer wrong-token-wrong-token-wrong-token-0000",
        "Bearer " + BROKER_EVENT_TOKEN + "x",
        BROKER_EVENT_TOKEN
      })
  void 토큰이_없거나_틀리면_401_AUTH_003이고_inbox에_남지_않는다(String authorization) throws Exception {
    // given
    UUID company = createCompany("PENDING", REQUESTED_AT, null);
    String event = decided(UUID.randomUUID(), company, "APPROVED", null, REQUESTED_AT);

    // when
    ResultActions result =
        mockMvc.perform(
            post(URL)
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .contentType(MediaType.APPLICATION_JSON)
                .content(event));

    // then
    expectProblem(result, 401, "AUTH-003");
    assertThat(inboxCount()).isZero();
    assertThat(company(company)).containsEntry("status", "PENDING");
  }

  @Test
  void 사용자_JWT로는_수신_경로를_부를_수_없다() throws Exception {
    // given
    UUID company = createCompany("PENDING", REQUESTED_AT, null);
    String event = decided(UUID.randomUUID(), company, "APPROVED", null, REQUESTED_AT);
    String userToken = TestTokens.valid();

    // when
    ResultActions result =
        mockMvc.perform(
            post(URL)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken)
                .contentType(MediaType.APPLICATION_JSON)
                .content(event));

    // then
    expectProblem(result, 401, "AUTH-003");
    assertThat(inboxCount()).isZero();
  }

  @Test
  void 처리_중_DB_오류면_500이고_inbox도_롤백되어_다시_보내면_처리된다() throws Exception {
    // given
    UUID company = createCompany("PENDING", REQUESTED_AT, null);
    String event = decided(UUID.randomUUID(), company, "APPROVED", null, REQUESTED_AT);
    ADMIN_JDBC.execute(
        "CREATE FUNCTION issuer.test_fail_company_update() RETURNS trigger LANGUAGE plpgsql"
            + " AS $$ BEGIN RAISE EXCEPTION 'test failure'; END $$");
    ADMIN_JDBC.execute(
        "CREATE TRIGGER test_fail_company_update BEFORE UPDATE ON issuer.companies"
            + " FOR EACH ROW EXECUTE FUNCTION issuer.test_fail_company_update()");

    // when
    ResultActions failed;
    try {
      failed = receive(event);
    } finally {
      ADMIN_JDBC.execute("DROP TRIGGER test_fail_company_update ON issuer.companies");
      ADMIN_JDBC.execute("DROP FUNCTION issuer.test_fail_company_update()");
    }
    ResultActions retried = receive(event);

    // then
    expectProblem(failed, 500, "COMMON-999");
    retried.andExpect(status().isOk());
    assertThat(body(retried)).contains("\"outcome\":\"APPLIED\"");
    assertThat(company(company)).containsEntry("status", "APPROVED");
    assertThat(inboxCount()).isEqualTo(1);
  }

  @ParameterizedTest
  @ValueSource(strings = {LINKED, ISSUED})
  void 연결_통보를_받으면_사업에_공모나_종목_ID가_저장된다(String eventType) throws Exception {
    // given
    UUID project = createProject("APPROVED", null);
    UUID target = UUID.randomUUID();

    // when
    ResultActions result = receive(link(UUID.randomUUID(), eventType, project, target));

    // then
    result.andExpect(status().isOk());
    assertThat(body(result)).contains("\"outcome\":\"APPLIED\"");
    assertThat(linked(project, eventType)).isEqualTo(target);
    assertThat(inboxCount()).isEqualTo(1);
  }

  @ParameterizedTest
  @ValueSource(strings = {LINKED, ISSUED})
  void 같은_eventId의_연결_통보가_두_번_오면_두_번째는_DUPLICATE다(String eventType) throws Exception {
    // given
    UUID project = createProject("APPROVED", null);
    UUID target = UUID.randomUUID();
    String event = link(UUID.randomUUID(), eventType, project, target);
    receive(event).andExpect(status().isOk());

    // when
    ResultActions result = receive(event);

    // then
    result.andExpect(status().isOk());
    assertThat(body(result)).contains("\"outcome\":\"DUPLICATE\"");
    assertThat(linked(project, eventType)).isEqualTo(target);
    assertThat(inboxCount()).isEqualTo(1);
  }

  @ParameterizedTest
  @ValueSource(strings = {LINKED, ISSUED})
  void 이미_다른_ID가_연결된_사업이면_무시하고_처음_값을_유지한다(String eventType) throws Exception {
    // given
    UUID project = createProject("APPROVED", null);
    UUID first = UUID.randomUUID();
    receive(link(UUID.randomUUID(), eventType, project, first)).andExpect(status().isOk());

    UUID ignoredEvent = UUID.randomUUID();

    // when
    ResultActions result = receive(link(ignoredEvent, eventType, project, UUID.randomUUID()));

    // then
    result.andExpect(status().isOk());
    assertThat(body(result)).contains("\"outcome\":\"IGNORED\"");
    assertThat(linked(project, eventType)).isEqualTo(first);
    assertThat(inboxCount()).isEqualTo(2);
    assertThat(inbox(ignoredEvent)).isEqualTo("broker");
  }

  @ParameterizedTest
  @ValueSource(strings = {LINKED, ISSUED})
  void 같은_ID를_다른_eventId로_다시_받으면_그대로_APPLIED다(String eventType) throws Exception {
    // given
    UUID project = createProject("APPROVED", null);
    UUID target = UUID.randomUUID();
    receive(link(UUID.randomUUID(), eventType, project, target)).andExpect(status().isOk());

    // when
    ResultActions result = receive(link(UUID.randomUUID(), eventType, project, target));

    // then
    assertThat(body(result)).contains("\"outcome\":\"APPLIED\"");
    assertThat(linked(project, eventType)).isEqualTo(target);
  }

  @ParameterizedTest
  @ValueSource(strings = {LINKED, ISSUED})
  void 없는_사업의_연결_통보는_inbox에만_남긴다(String eventType) throws Exception {
    // given
    UUID missing = UUID.randomUUID();

    // when
    ResultActions result = receive(link(UUID.randomUUID(), eventType, missing, UUID.randomUUID()));

    // then
    result.andExpect(status().isOk());
    assertThat(body(result)).contains("\"outcome\":\"IGNORED\"");
    assertThat(inboxCount()).isEqualTo(1);
  }

  @ParameterizedTest
  @ValueSource(strings = {LINKED, ISSUED})
  void 연결_통보의_aggregateId가_사업_ID와_다르거나_ID가_빠지면_400이고_inbox에_남지_않는다(String eventType)
      throws Exception {
    // given
    UUID project = createProject("APPROVED", null);
    String mismatched =
        envelope(
            UUID.randomUUID().toString(),
            eventType,
            UUID.randomUUID().toString(),
            linkPayload(eventType, project, UUID.randomUUID()));
    String missingTarget =
        envelope(
            UUID.randomUUID().toString(),
            eventType,
            project.toString(),
            "{\"projectId\":\"" + project + "\",\"linkedAt\":\"2026-12-03T00:00:00Z\"}");

    // when
    ResultActions first = receive(mismatched);
    ResultActions second = receive(missingTarget);

    // then
    expectProblem(first, 400, "COMMON-001");
    expectProblem(second, 400, "COMMON-001");
    assertThat(inboxCount()).isZero();
  }

  private static String link(UUID eventId, String eventType, UUID project, UUID target) {
    return envelope(
        eventId.toString(), eventType, project.toString(), linkPayload(eventType, project, target));
  }

  private static String linkPayload(String eventType, UUID project, UUID target) {
    return LINKED.equals(eventType)
        ? "{\"projectId\":\""
            + project
            + "\",\"offeringId\":\""
            + target
            + "\",\"linkedAt\":\"2026-12-03T00:00:00Z\"}"
        : "{\"projectId\":\""
            + project
            + "\",\"securityId\":\""
            + target
            + "\",\"issuedAt\":\"2026-12-03T00:00:00Z\"}";
  }

  private static UUID linked(UUID project, String eventType) {
    String column = LINKED.equals(eventType) ? "offering_id" : "security_id";
    return ADMIN_JDBC.queryForObject(
        "SELECT " + column + " FROM issuer.projects WHERE id = ?", UUID.class, project);
  }

  private ResultActions receive(String event) throws Exception {
    return mockMvc.perform(
        post(URL)
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + BROKER_EVENT_TOKEN)
            .contentType(MediaType.APPLICATION_JSON)
            .content(event));
  }

  private static String decided(
      UUID eventId, UUID company, String decision, String reason, Instant requestedAt) {
    String payload =
        "{\"companyId\":\""
            + company
            + "\",\"decision\":\""
            + decision
            + "\""
            + (reason == null ? "" : ",\"reason\":\"" + reason + "\"")
            + ",\"decidedAt\":\"2026-12-03T00:00:00Z\",\"requestedAt\":\""
            + requestedAt
            + "\"}";
    return envelope(eventId.toString(), DECIDED, company.toString(), payload);
  }

  private static String reviewChanged(
      UUID eventId, UUID project, UUID review, String status, String reason) {
    return reviewChanged(eventId, project, review, "1", status, reason);
  }

  // sequence는 JSON 값 그대로 넣는다. null이면 필드를 빼서 누락을 만든다.
  private static String reviewChanged(
      UUID eventId, UUID project, UUID review, String sequence, String status, String reason) {
    String payload =
        "{\"reviewId\":\""
            + review
            + "\",\"projectId\":\""
            + project
            + "\""
            + (sequence == null ? "" : ",\"sequence\":" + sequence)
            + ",\"status\":\""
            + status
            + "\""
            + (reason == null ? "" : ",\"reason\":\"" + reason + "\"")
            + ",\"changedAt\":\"2026-12-03T00:00:00Z\"}";
    return envelope(eventId.toString(), REVIEW_CHANGED, project.toString(), payload);
  }

  private static String envelope(
      String eventId, String eventType, String aggregateId, String payload) {
    StringBuilder json = new StringBuilder("{");
    json.append("\"occurredAt\":\"2026-12-03T00:00:00Z\"");
    if (eventId != null) {
      json.append(",\"eventId\":\"").append(eventId).append('"');
    }
    if (eventType != null) {
      json.append(",\"eventType\":\"").append(eventType).append('"');
    }
    if (aggregateId != null) {
      json.append(",\"aggregateId\":\"").append(aggregateId).append('"');
    }
    if (payload != null) {
      json.append(",\"payload\":").append(payload);
    }
    return json.append('}').toString();
  }

  private UUID createCompany(String status, Instant changedAt, String reason) {
    return createCompany(UUID.randomUUID(), status, changedAt, reason);
  }

  private UUID createCompany(UUID id, String status, Instant changedAt, String reason) {
    ADMIN_JDBC.update(
        "INSERT INTO issuer.companies"
            + " (id, business_number, name, status, status_changed_at, review_reason)"
            + " VALUES (?, ?, '원코인', ?, ?, ?)",
        id,
        String.valueOf(1_000_000_000L + Math.floorMod(id.hashCode(), 1_000_000_000)),
        status,
        Timestamp.from(changedAt),
        reason);
    return id;
  }

  private UUID createProject(String status, UUID reviewId) {
    return createProject(status, reviewId, 0);
  }

  private UUID createProject(String status, UUID reviewId, long sequence) {
    UUID company = createCompany("APPROVED", REQUESTED_AT, null);
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.projects (company_id, name, summary, funding_purpose, business_cost,"
            + " status, current_review_id, current_review_sequence)"
            + " VALUES (?, 'A', '요약', '목적', 1, ?, ?, ?) RETURNING id",
        UUID.class,
        company,
        status,
        reviewId,
        sequence);
  }

  private static long projectSequence(UUID id) {
    return ADMIN_JDBC.queryForObject(
        "SELECT current_review_sequence FROM issuer.projects WHERE id = ?", Long.class, id);
  }

  private static Map<String, Object> company(UUID id) {
    return ADMIN_JDBC.queryForMap(
        "SELECT status, review_reason, status_changed_at FROM issuer.companies WHERE id = ?", id);
  }

  private static String projectStatus(UUID id) {
    return ADMIN_JDBC.queryForObject(
        "SELECT status FROM issuer.projects WHERE id = ?", String.class, id);
  }

  private static int inboxCount() {
    return ADMIN_JDBC.queryForObject(
        "SELECT count(*) FROM issuer.integration_inboxes", Integer.class);
  }

  private static String inbox(UUID eventId) {
    return ADMIN_JDBC.queryForObject(
        "SELECT source_service FROM issuer.integration_inboxes WHERE event_id = ?",
        String.class,
        eventId);
  }

  private static String body(ResultActions result) throws Exception {
    return result.andReturn().getResponse().getContentAsString();
  }
}
