package com.woncoin.issuer.project;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.issuer.global.support.IntegrationTestSupport;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

// 사업 심사 요청(CEO-006)과 보완 제출(CEO-032). 둘 다 사업 상태와 편지를 한 트랜잭션에 저장한다.
class ProjectReviewRequestIntegrationTest extends IntegrationTestSupport {

  private static final String CHECKSUM = "a".repeat(64);

  @Autowired private MockMvc mockMvc;
  @Autowired private JwtTokenProvider jwtTokenProvider;

  @Test
  void 작성_중_사업의_심사를_요청하면_202이고_SUBMITTED와_심사_ID와_편지가_함께_저장된다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID company = createCompany(me);
    UUID project = createProject(company, "DRAFT", null);
    UUID plan = createDocument(project, "BUSINESS_PLAN", 0);
    UUID cost = createDocument(project, "COST_ESTIMATE", 2);

    // when
    ResultActions result = requestReview(me, project, "key-1", List.of(cost, plan));

    // then
    result.andExpect(status().isAccepted());
    Map<String, Object> response = JsonPath.read(body(result), "$");
    assertThat(response)
        .containsOnlyKeys("reviewId", "status")
        .containsEntry("status", "SUBMITTED");
    String reviewId = (String) response.get("reviewId");
    assertThat(UUID.fromString(reviewId)).isNotNull();
    assertThat(project(project))
        .containsEntry("status", "SUBMITTED")
        .containsEntry("current_review_id", UUID.fromString(reviewId));
    Map<String, Object> outbox = onlyOutbox();
    assertThat(outbox)
        .containsEntry("event_type", "PROJECT_REVIEW_REQUESTED")
        .containsEntry("aggregate_id", project.toString())
        .containsEntry("status", "PENDING");
    String payload = (String) outbox.get("payload");
    assertThat(JsonPath.<Map<String, Object>>read(payload, "$"))
        .containsOnlyKeys("reviewId", "projectId", "companyId", "documents")
        .containsEntry("reviewId", reviewId)
        .containsEntry("projectId", project.toString())
        .containsEntry("companyId", company.toString());
    List<Map<String, Object>> documents = JsonPath.read(payload, "$.documents");
    assertThat(documents)
        .containsExactly(
            Map.of(
                "documentId",
                cost.toString(),
                "documentType",
                "COST_ESTIMATE",
                "version",
                2,
                "objectRef",
                "project-documents/" + cost + ".pdf",
                "checksum",
                CHECKSUM),
            Map.of(
                "documentId",
                plan.toString(),
                "documentType",
                "BUSINESS_PLAN",
                "version",
                0,
                "objectRef",
                "project-documents/" + plan + ".pdf",
                "checksum",
                CHECKSUM));
  }

  @Test
  void 반려된_사업은_새_심사_ID로_다시_심사를_요청할_수_있다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID oldReview = UUID.randomUUID();
    UUID project = createProject(createCompany(me), "REJECTED", oldReview);
    UUID plan = createDocument(project, "BUSINESS_PLAN", 0);

    // when
    ResultActions result = requestReview(me, project, "key-1", List.of(plan));

    // then
    result.andExpect(status().isAccepted());
    UUID reviewId = UUID.fromString(JsonPath.read(body(result), "$.reviewId"));
    assertThat(reviewId).isNotEqualTo(oldReview);
    assertThat(project(project))
        .containsEntry("status", "SUBMITTED")
        .containsEntry("current_review_id", reviewId);
  }

  @Test
  void 재심사로_심사_ID가_바뀌면_결과_순번이_0으로_돌아간다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "REJECTED", UUID.randomUUID());
    ADMIN_JDBC.update(
        "UPDATE issuer.projects SET current_review_sequence = 5 WHERE id = ?", project);
    UUID plan = createDocument(project, "BUSINESS_PLAN", 0);

    // when
    ResultActions result = requestReview(me, project, "key-1", List.of(plan));

    // then
    result.andExpect(status().isAccepted());
    assertThat(
            ADMIN_JDBC.queryForObject(
                "SELECT current_review_sequence FROM issuer.projects WHERE id = ?",
                Long.class,
                project))
        .isZero();
  }

  @Test
  void 같은_키_같은_본문을_다시_보내면_처음_응답을_돌려주고_편지는_한_통이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "DRAFT", null);
    UUID plan = createDocument(project, "BUSINESS_PLAN", 0);
    String first = body(requestReview(me, project, "key-1", List.of(plan)));

    // when
    ResultActions retry = requestReview(me, project, "key-1", List.of(plan));

    // then
    retry.andExpect(status().isAccepted()).andExpect(content().json(first, JsonCompareMode.STRICT));
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
  }

  @Test
  void 같은_키에_다른_증빙이면_409_COMMON_006이고_편지는_한_통이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "DRAFT", null);
    UUID plan = createDocument(project, "BUSINESS_PLAN", 0);
    UUID cost = createDocument(project, "COST_ESTIMATE", 0);
    requestReview(me, project, "key-1", List.of(plan)).andExpect(status().isAccepted());

    // when
    ResultActions result = requestReview(me, project, "key-1", List.of(plan, cost));

    // then
    expectProblem(result, 409, "COMMON-006");
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "SUBMITTED",
        "UNDER_REVIEW",
        "SUPPLEMENT_REQUIRED",
        "APPROVED",
        "IN_PROGRESS",
        "COMPLETED"
      })
  void 작성_중이나_반려가_아닌_사업은_422_COMMON_007이고_편지와_멱등_기록이_없다(String current) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID review = UUID.randomUUID();
    UUID project = createProject(createCompany(me), current, review);
    UUID plan = createDocument(project, "BUSINESS_PLAN", 0);

    // when
    ResultActions result = requestReview(me, project, "key-1", List.of(plan));

    // then
    expectProblem(result, 422, "COMMON-007");
    assertThat(project(project))
        .containsEntry("status", current)
        .containsEntry("current_review_id", review);
    assertThat(count("issuer.integration_outboxes")).isZero();
    assertThat(count("issuer.idempotency_records")).isZero();
  }

  @Test
  void 남의_사업_증빙과_없는_증빙은_같은_422_COMMON_007이고_편지가_없다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID company = createCompany(me);
    UUID project = createProject(company, "DRAFT", null);
    UUID plan = createDocument(project, "BUSINESS_PLAN", 0);
    UUID otherProject = createProject(company, "DRAFT", null);
    UUID foreignDocument = createDocument(otherProject, "BUSINESS_PLAN", 0);

    // when
    ResultActions foreign = requestReview(me, project, "key-1", List.of(plan, foreignDocument));
    ResultActions missing = requestReview(me, project, "key-2", List.of(plan, UUID.randomUUID()));

    // then
    expectProblem(foreign, 422, "COMMON-007");
    expectProblem(missing, 422, "COMMON-007");
    Map<String, Object> foreignBody = JsonPath.read(body(foreign), "$");
    Map<String, Object> missingBody = JsonPath.read(body(missing), "$");
    assertThat(missingBody).isEqualTo(foreignBody);
    assertThat(project(project)).containsEntry("status", "DRAFT");
    assertThat(count("issuer.integration_outboxes")).isZero();
    assertThat(count("issuer.idempotency_records")).isZero();
  }

  @ParameterizedTest
  @MethodSource("invalidBodies")
  void 증빙_목록이_없거나_비었거나_형식이_틀리거나_중복이면_400_COMMON_001이다(String requestBody) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "DRAFT", null);

    // when
    ResultActions result = send(me, reviewRequests(project), "key-1", requestBody);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertThat(project(project)).containsEntry("status", "DRAFT");
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  static Stream<String> invalidBodies() {
    String id = UUID.randomUUID().toString();
    String many =
        Stream.generate(() -> "\"" + UUID.randomUUID() + "\"")
            .limit(101)
            .reduce((a, b) -> a + "," + b)
            .orElseThrow();
    return Stream.of(
        "{}",
        "{\"documentIds\":[]}",
        "{\"documentIds\":null}",
        "{\"documentIds\":[null]}",
        "{\"documentIds\":[\"not-a-uuid\"]}",
        "{\"documentIds\":\"" + id + "\"}",
        "{\"documentIds\":[\"" + id + "\",\"" + id + "\"]}",
        "{\"documentIds\":[" + many + "]}");
  }

  @Test
  void 남의_사업과_없는_사업은_같은_404_COMMON_004이고_편지가_없다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    long other = createUser("ceo02", "ACTIVE");
    UUID foreign = createProject(createCompany(other), "DRAFT", null);
    UUID document = createDocument(foreign, "BUSINESS_PLAN", 0);

    // when
    ResultActions foreignResult = requestReview(me, foreign, "key-1", List.of(document));
    ResultActions missingResult = requestReview(me, UUID.randomUUID(), "key-2", List.of(document));

    // then
    expectProblem(foreignResult, 404, "COMMON-004");
    expectProblem(missingResult, 404, "COMMON-004");
    assertThat(project(foreign)).containsEntry("status", "DRAFT");
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @Test
  void 비활성_사용자는_403_AUTH_002이고_편지가_없다() throws Exception {
    // given
    long me = createUser("ceo01", "INACTIVE");
    UUID project = createProject(createCompany(me), "DRAFT", null);
    UUID plan = createDocument(project, "BUSINESS_PLAN", 0);

    // when
    ResultActions result = requestReview(me, project, "key-1", List.of(plan));

    // then
    expectProblem(result, 403, "AUTH-002");
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @Test
  void 멱등_키가_없으면_400_COMMON_001이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "DRAFT", null);
    UUID plan = createDocument(project, "BUSINESS_PLAN", 0);

    // when
    ResultActions result = send(me, reviewRequests(project), null, documentIds(List.of(plan)));

    // then
    expectProblem(result, 400, "COMMON-001");
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @Test
  void 편지_저장이_실패하면_사업_상태와_심사_ID와_멱등_기록도_롤백된다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "DRAFT", null);
    UUID plan = createDocument(project, "BUSINESS_PLAN", 0);

    // when
    ResultActions failed =
        failingOutboxInserts(() -> requestReview(me, project, "key-1", List.of(plan)));

    // then
    expectProblem(failed, 500, "COMMON-999");
    assertThat(project(project))
        .containsEntry("status", "DRAFT")
        .containsEntry("current_review_id", null);
    assertThat(count("issuer.integration_outboxes")).isZero();
    assertThat(count("issuer.idempotency_records")).isZero();
  }

  @Test
  void 보완_요청_상태에서_지금_심사_ID로_보완을_내면_202이고_SUBMITTED와_보완_편지가_저장된다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID company = createCompany(me);
    UUID review = UUID.randomUUID();
    UUID project = createProject(company, "SUPPLEMENT_REQUIRED", review);
    UUID plan = createDocument(project, "BUSINESS_PLAN", 1);

    // when
    ResultActions result = supplement(me, project, "key-1", review, List.of(plan));

    // then
    result
        .andExpect(status().isAccepted())
        .andExpect(
            content()
                .json(
                    "{\"reviewId\":\"" + review + "\",\"status\":\"SUBMITTED\"}",
                    JsonCompareMode.STRICT));
    assertThat(project(project))
        .containsEntry("status", "SUBMITTED")
        .containsEntry("current_review_id", review);
    Map<String, Object> outbox = onlyOutbox();
    assertThat(outbox)
        .containsEntry("event_type", "PROJECT_REVIEW_SUPPLEMENTED")
        .containsEntry("aggregate_id", project.toString());
    String payload = (String) outbox.get("payload");
    assertThat(JsonPath.<Map<String, Object>>read(payload, "$"))
        .containsOnlyKeys("reviewId", "projectId", "companyId", "documents")
        .containsEntry("reviewId", review.toString())
        .containsEntry("companyId", company.toString());
    assertThat(JsonPath.<List<String>>read(payload, "$.documents[*].documentId"))
        .containsExactly(plan.toString());
    assertThat(JsonPath.<List<Integer>>read(payload, "$.documents[*].version")).containsExactly(1);
  }

  @Test
  void 보완을_같은_키로_다시_보내면_편지는_한_통이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID review = UUID.randomUUID();
    UUID project = createProject(createCompany(me), "SUPPLEMENT_REQUIRED", review);
    UUID plan = createDocument(project, "BUSINESS_PLAN", 1);
    String first = body(supplement(me, project, "key-1", review, List.of(plan)));

    // when
    ResultActions retry = supplement(me, project, "key-1", review, List.of(plan));

    // then
    retry.andExpect(status().isAccepted()).andExpect(content().json(first, JsonCompareMode.STRICT));
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
  }

  @ParameterizedTest
  @ValueSource(strings = {"DRAFT", "SUBMITTED", "UNDER_REVIEW", "APPROVED", "REJECTED"})
  void 보완_요청_상태가_아니면_보완은_422_COMMON_007이다(String current) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID review = UUID.randomUUID();
    UUID project = createProject(createCompany(me), current, review);
    UUID plan = createDocument(project, "BUSINESS_PLAN", 0);

    // when
    ResultActions result = supplement(me, project, "key-1", review, List.of(plan));

    // then
    expectProblem(result, 422, "COMMON-007");
    assertThat(project(project)).containsEntry("status", current);
    assertThat(count("issuer.integration_outboxes")).isZero();
    assertThat(count("issuer.idempotency_records")).isZero();
  }

  @Test
  void 지금_심사가_아닌_reviewId로_보완하면_422_COMMON_007이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "SUPPLEMENT_REQUIRED", UUID.randomUUID());
    UUID plan = createDocument(project, "BUSINESS_PLAN", 0);

    // when
    ResultActions result = supplement(me, project, "key-1", UUID.randomUUID(), List.of(plan));

    // then
    expectProblem(result, 422, "COMMON-007");
    assertThat(project(project)).containsEntry("status", "SUPPLEMENT_REQUIRED");
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @Test
  void 보완에_남의_사업_증빙을_넣으면_422_COMMON_007이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID company = createCompany(me);
    UUID review = UUID.randomUUID();
    UUID project = createProject(company, "SUPPLEMENT_REQUIRED", review);
    UUID foreign = createDocument(createProject(company, "DRAFT", null), "BUSINESS_PLAN", 0);

    // when
    ResultActions result = supplement(me, project, "key-1", review, List.of(foreign));

    // then
    expectProblem(result, 422, "COMMON-007");
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "{\"documentIds\":[\"00000000-0000-4000-8000-000000000001\"]}",
        "{\"reviewId\":null,\"documentIds\":[\"00000000-0000-4000-8000-000000000001\"]}",
        "{\"reviewId\":\"not-a-uuid\",\"documentIds\":[\"00000000-0000-4000-8000-000000000001\"]}",
        "{\"reviewId\":\"00000000-0000-4000-8000-000000000002\",\"documentIds\":[]}"
      })
  void 보완_본문_형식이_틀리면_400_COMMON_001이다(String requestBody) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "SUPPLEMENT_REQUIRED", UUID.randomUUID());

    // when
    ResultActions result = send(me, reviewSupplements(project), "key-1", requestBody);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @Test
  void 보완_편지_저장이_실패하면_보완_요청_상태가_유지된다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID review = UUID.randomUUID();
    UUID project = createProject(createCompany(me), "SUPPLEMENT_REQUIRED", review);
    UUID plan = createDocument(project, "BUSINESS_PLAN", 0);

    // when
    ResultActions failed =
        failingOutboxInserts(() -> supplement(me, project, "key-1", review, List.of(plan)));

    // then
    expectProblem(failed, 500, "COMMON-999");
    assertThat(project(project)).containsEntry("status", "SUPPLEMENT_REQUIRED");
    assertThat(count("issuer.idempotency_records")).isZero();
  }

  private ResultActions requestReview(long userId, UUID project, String key, List<UUID> documents)
      throws Exception {
    return send(userId, reviewRequests(project), key, documentIds(documents));
  }

  private ResultActions supplement(
      long userId, UUID project, String key, UUID review, List<UUID> documents) throws Exception {
    String requestBody = "{\"reviewId\":\"" + review + "\"," + documentIds(documents).substring(1);
    return send(userId, reviewSupplements(project), key, requestBody);
  }

  private ResultActions send(long userId, String url, String key, String requestBody)
      throws Exception {
    MockHttpServletRequestBuilder request =
        post(url)
            .header(
                HttpHeaders.AUTHORIZATION,
                "Bearer " + jwtTokenProvider.issue(userId, "USER").value())
            .contentType(MediaType.APPLICATION_JSON)
            .content(requestBody);
    if (key != null) {
      request.header("Idempotency-Key", key);
    }
    return mockMvc.perform(request);
  }

  private static String documentIds(List<UUID> documents) {
    return "{\"documentIds\":["
        + String.join(",", documents.stream().map(id -> "\"" + id + "\"").toList())
        + "]}";
  }

  private static String reviewRequests(UUID project) {
    return "/api/v1/projects/" + project + "/review-requests";
  }

  private static String reviewSupplements(UUID project) {
    return "/api/v1/projects/" + project + "/review-supplements";
  }

  private static long createUser(String loginId, String status) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.users (login_id, role, status) VALUES (?, 'USER', ?) RETURNING id",
        Long.class,
        loginId,
        status);
  }

  private static UUID createCompany(long ownerId) {
    UUID company =
        ADMIN_JDBC.queryForObject(
            "INSERT INTO issuer.companies (business_number, name, status)"
                + " VALUES (lpad((floor(random() * 1e10))::bigint::text, 10, '0'), '원코인', 'APPROVED')"
                + " RETURNING id",
            UUID.class);
    ADMIN_JDBC.update(
        "INSERT INTO issuer.company_members (company_id, user_id, role) VALUES (?, ?, 'OWNER')",
        company,
        ownerId);
    return company;
  }

  private static UUID createProject(UUID company, String status, UUID reviewId) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.projects"
            + " (company_id, name, summary, funding_purpose, business_cost, status, current_review_id)"
            + " VALUES (?, 'A', '요약', '목적', 1, ?, ?) RETURNING id",
        UUID.class,
        company,
        status,
        reviewId);
  }

  private static UUID createDocument(UUID project, String type, int version) {
    UUID id = UUID.randomUUID();
    long uploader =
        ADMIN_JDBC.queryForObject(
            "SELECT m.user_id FROM issuer.projects p"
                + " JOIN issuer.company_members m ON m.company_id = p.company_id"
                + " WHERE p.id = ? LIMIT 1",
            Long.class,
            project);
    ADMIN_JDBC.update(
        "INSERT INTO issuer.project_documents"
            + " (id, project_id, document_type, version, object_ref, checksum, uploaded_by)"
            + " VALUES (?, ?, ?, ?, ?, ?, ?)",
        id,
        project,
        type,
        version,
        "project-documents/" + id + ".pdf",
        CHECKSUM,
        uploader);
    return id;
  }

  private static Map<String, Object> project(UUID id) {
    return ADMIN_JDBC.queryForMap(
        "SELECT status, current_review_id FROM issuer.projects WHERE id = ?", id);
  }

  private static Map<String, Object> onlyOutbox() {
    return ADMIN_JDBC.queryForMap(
        "SELECT event_type, aggregate_id, status, payload::text AS payload"
            + " FROM issuer.integration_outboxes");
  }

  private static int count(String table) {
    return ADMIN_JDBC.queryForObject("SELECT count(*) FROM " + table, Integer.class);
  }

  private static String body(ResultActions result) throws Exception {
    return result.andReturn().getResponse().getContentAsString();
  }
}
