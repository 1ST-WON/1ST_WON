package com.woncoin.issuer.performance;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.issuer.global.client.FakeBroker;
import com.woncoin.issuer.global.support.IssuerApiTestSupport;
import com.woncoin.issuer.global.support.TestClock;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.ResultActions;

// 실적 제출(CEO-021)과 검토 결과 조회(CEO-022). 제출은 Issuer DB만 보고, 조회는 Broker 원본을 읽는다.
class PerformanceReportIntegrationTest extends IssuerApiTestSupport {

  private static final UUID SECURITY = UUID.fromString("5e000000-0000-4000-8000-000000000001");
  private static final Instant NOW = Instant.parse("2026-12-04T01:02:03.456789Z");

  @Test
  void 종목이_발행된_사업의_실적을_내면_202이고_보고서와_증빙과_편지가_저장된다() throws Exception {
    // given
    TestClock.INSTANCE.pin(NOW);
    long me = createUser("ceo01", "ACTIVE");
    UUID company = createCompany(me);
    UUID project = createProject(company, "APPROVED", null);
    linkSecurity(project, SECURITY);
    UUID document = createDocument(project, "OTHER", 1);

    // when
    ResultActions result = submit(me, project, "key-1", report(List.of(document)));

    // then
    result.andExpect(status().isAccepted());
    Map<String, Object> response = JsonPath.read(body(result), "$");
    assertThat(response)
        .containsOnlyKeys("reportId", "reviewStatus", "reason")
        .containsEntry("reviewStatus", "SUBMITTED")
        .containsEntry("reason", null);
    UUID reportId = UUID.fromString((String) response.get("reportId"));
    assertThat(
            ADMIN_JDBC.queryForMap(
                "SELECT project_id, period_start, period_end, summary, submitted_at"
                    + " FROM issuer.performance_reports WHERE id = ?",
                reportId))
        .containsEntry("project_id", project)
        .containsEntry("period_start", Date.valueOf(LocalDate.parse("2026-10-01")))
        .containsEntry("period_end", Date.valueOf(LocalDate.parse("2026-10-31")))
        .containsEntry("summary", "10월 매출")
        .containsEntry("submitted_at", Timestamp.from(NOW));
    assertThat(
            ADMIN_JDBC.queryForList(
                "SELECT document_id FROM issuer.report_documents WHERE report_id = ?",
                UUID.class,
                reportId))
        .containsExactly(document);
    assertThat(outboxes()).hasSize(1);
    Map<String, Object> outbox = outboxes().getFirst();
    assertThat(outbox)
        .containsEntry("event_type", "PERFORMANCE_REPORT_SUBMITTED")
        .containsEntry("aggregate_id", project.toString());
    String payload = (String) outbox.get("payload");
    assertThat(JsonPath.<Map<String, Object>>read(payload, "$"))
        .containsOnlyKeys(
            "reportId",
            "projectId",
            "companyId",
            "securityId",
            "periodStart",
            "periodEnd",
            "summary",
            "submittedAt",
            "documents")
        .containsEntry("reportId", reportId.toString())
        .containsEntry("companyId", company.toString())
        .containsEntry("securityId", SECURITY.toString())
        .containsEntry("periodStart", "2026-10-01")
        .containsEntry("periodEnd", "2026-10-31")
        .containsEntry("submittedAt", NOW.toString());
    assertThat(JsonPath.<List<Map<String, Object>>>read(payload, "$.documents"))
        .containsExactly(
            Map.of(
                "documentId",
                document.toString(),
                "documentType",
                "OTHER",
                "version",
                1,
                "objectRef",
                "project-documents/" + document + ".pdf",
                "checksum",
                CHECKSUM));
  }

  @Test
  void 종목이_없는_사업은_422_COMMON_007이고_보고서와_편지가_없다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", null);
    UUID document = createDocument(project, "OTHER", 0);

    // when
    ResultActions result = submit(me, project, "key-1", report(List.of(document)));

    // then
    expectProblem(result, 422, "COMMON-007");
    assertThat(count("issuer.performance_reports")).isZero();
    assertThat(count("issuer.integration_outboxes")).isZero();
    assertThat(count("issuer.idempotency_records")).isZero();
  }

  @Test
  void 종목_통보가_공모_통보보다_먼저_와도_두_값이_저장되고_종목_통보_뒤부터_실적을_받는다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", null);
    UUID document = createDocument(project, "OTHER", 0);
    UUID offering = UUID.randomUUID();
    ResultActions before = submit(me, project, "key-1", report(List.of(document)));

    // when
    notify(project, "PROJECT_SECURITY_ISSUED", "securityId", SECURITY, "issuedAt");
    notify(project, "PROJECT_OFFERING_LINKED", "offeringId", offering, "linkedAt");
    ResultActions after = submit(me, project, "key-2", report(List.of(document)));

    // then
    expectProblem(before, 422, "COMMON-007");
    after.andExpect(status().isAccepted());
    assertThat(projectRow(project))
        .containsEntry("offering_id", offering)
        .containsEntry("security_id", SECURITY);
    assertThat(
            getAs(me, "/api/v1/projects/" + project).andReturn().getResponse().getContentAsString())
        .contains("\"offeringId\":\"" + offering + "\"")
        .contains("\"securityId\":\"" + SECURITY + "\"");
  }

  @Test
  void 같은_키_같은_본문이면_처음_응답이고_보고서와_편지는_하나다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", null);
    linkSecurity(project, SECURITY);
    UUID document = createDocument(project, "OTHER", 0);
    String first = body(submit(me, project, "key-1", report(List.of(document))));

    // when
    ResultActions retry = submit(me, project, "key-1", report(List.of(document)));

    // then
    retry.andExpect(status().isAccepted()).andExpect(content().json(first, JsonCompareMode.STRICT));
    assertThat(count("issuer.performance_reports")).isEqualTo(1);
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
  }

  @Test
  void 같은_키에_다른_본문이면_409_COMMON_006이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", null);
    linkSecurity(project, SECURITY);
    UUID first = createDocument(project, "OTHER", 0);
    UUID second = createDocument(project, "OTHER", 1);
    submit(me, project, "key-1", report(List.of(first))).andExpect(status().isAccepted());

    // when
    ResultActions result = submit(me, project, "key-1", report(List.of(first, second)));

    // then
    expectProblem(result, 409, "COMMON-006");
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
  }

  @Test
  void 남의_사업_증빙과_없는_증빙은_같은_422_COMMON_007이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID company = createCompany(me);
    UUID project = createProject(company, "APPROVED", null);
    linkSecurity(project, SECURITY);
    UUID foreign = createDocument(createProject(company, "DRAFT", null), "BUSINESS_PLAN", 0);

    // when
    ResultActions foreignResult = submit(me, project, "key-1", report(List.of(foreign)));
    ResultActions missing = submit(me, project, "key-2", report(List.of(UUID.randomUUID())));

    // then
    expectProblem(foreignResult, 422, "COMMON-007");
    expectProblem(missing, 422, "COMMON-007");
    assertThat(count("issuer.performance_reports")).isZero();
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @Test
  void 실적_제출에서_남의_사업과_없는_사업은_같은_404다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID foreign = createProject(createCompany(createUser("ceo02", "ACTIVE")), "APPROVED", null);
    linkSecurity(foreign, SECURITY);
    UUID document = createDocument(foreign, "OTHER", 0);

    // when
    ResultActions foreignResult = submit(me, foreign, "key-1", report(List.of(document)));
    ResultActions missing = submit(me, UUID.randomUUID(), "key-2", report(List.of(document)));

    // then
    expectProblem(foreignResult, 404, "COMMON-004");
    expectProblem(missing, 404, "COMMON-004");
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @Test
  void 실적_제출에서_비활성은_403이고_없는_사용자는_401이다() throws Exception {
    // given
    long inactive = createUser("ceo01", "INACTIVE");
    UUID project = createProject(createCompany(inactive), "APPROVED", null);
    linkSecurity(project, SECURITY);
    UUID document = createDocument(project, "OTHER", 0);

    // when
    ResultActions blocked = submit(inactive, project, "key-1", report(List.of(document)));
    ResultActions missing = submit(999L, project, "key-2", report(List.of(document)));

    // then
    expectProblem(blocked, 403, "AUTH-002");
    expectProblem(missing, 401, "AUTH-004");
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "{\"periodStart\":\"2026-10-31\",\"periodEnd\":\"2026-10-01\",\"summary\":\"s\",\"documentIds\":[\"00000000-0000-4000-8000-000000000001\"]}",
        "{\"periodEnd\":\"2026-10-31\",\"summary\":\"s\",\"documentIds\":[\"00000000-0000-4000-8000-000000000001\"]}",
        "{\"periodStart\":\"2026-10-01\",\"periodEnd\":\"2026-10-31\",\"documentIds\":[\"00000000-0000-4000-8000-000000000001\"]}",
        "{\"periodStart\":\"2026-10-01\",\"periodEnd\":\"2026-10-31\",\"summary\":\" \",\"documentIds\":[\"00000000-0000-4000-8000-000000000001\"]}",
        "{\"periodStart\":\"2026-10-01\",\"periodEnd\":\"2026-10-31\",\"summary\":\"s\",\"documentIds\":[]}",
        "{\"periodStart\":\"2026-10-01\",\"periodEnd\":\"2026-10-31\",\"summary\":\"s\",\"documentIds\":[\"00000000-0000-4000-8000-000000000001\",\"00000000-0000-4000-8000-000000000001\"]}",
        "{\"periodStart\":\"2026/10/01\",\"periodEnd\":\"2026-10-31\",\"summary\":\"s\",\"documentIds\":[\"00000000-0000-4000-8000-000000000001\"]}"
      })
  void 실적_본문_형식이_틀리면_400_COMMON_001이다(String requestBody) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", null);
    linkSecurity(project, SECURITY);

    // when
    ResultActions result = submit(me, project, "key-1", requestBody);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @Test
  void 편지_저장이_실패하면_보고서와_멱등_기록도_롤백된다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", null);
    linkSecurity(project, SECURITY);
    UUID document = createDocument(project, "OTHER", 0);

    // when
    ResultActions failed =
        failingOutboxInserts(() -> submit(me, project, "key-1", report(List.of(document))));

    // then
    expectProblem(failed, 500, "COMMON-999");
    assertThat(count("issuer.performance_reports")).isZero();
    assertThat(count("issuer.report_documents")).isZero();
    assertThat(count("issuer.idempotency_records")).isZero();
  }

  @Test
  void 멤버는_Broker의_검토_결과_목록을_받고_페이지_조건을_그대로_넘긴다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", null);
    UUID reportId = UUID.randomUUID();
    String list =
        "{\"items\":[{\"reportId\":\""
            + reportId
            + "\",\"reviewStatus\":\"REJECTED\",\"reason\":\"증빙 부족\"}],"
            + "\"page\":1,\"size\":5,\"totalCount\":6}";
    BROKER.json(reportsPath(project), list);

    // when
    ResultActions result = getAs(me, url(project) + "?page=1&size=5");

    // then
    result.andExpect(status().isOk()).andExpect(content().json(list, JsonCompareMode.STRICT));
    assertThat(BROKER.requests())
        .extracting(
            FakeBroker.Recorded::path,
            FakeBroker.Recorded::query,
            FakeBroker.Recorded::projectHeader)
        .containsExactly(tuple(reportsPath(project), "page=1&size=5", project.toString()));
  }

  @ParameterizedTest
  @ValueSource(strings = {"page=-1", "size=0", "size=101", "page=01", "page=1&page=2"})
  void 검토_결과_페이지_조건이_틀리면_400이고_Broker를_부르지_않는다(String query) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", null);

    // when
    ResultActions result = getAs(me, url(project) + "?" + query);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertThat(BROKER.requests()).isEmpty();
  }

  @Test
  void 검토_결과에서_남의_사업은_404이고_비활성은_403이며_Broker를_부르지_않는다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    long inactive = createUser("ceo02", "INACTIVE");
    UUID foreign = createProject(createCompany(inactive), "APPROVED", null);

    // when
    ResultActions foreignResult = getAs(me, url(foreign));
    ResultActions blocked = getAs(inactive, url(foreign));
    ResultActions missing = getAs(999L, url(foreign));

    // then
    expectProblem(foreignResult, 404, "COMMON-004");
    expectProblem(blocked, 403, "AUTH-002");
    expectProblem(missing, 401, "AUTH-004");
    assertThat(BROKER.requests()).isEmpty();
  }

  @Test
  void 검토_결과에서_Broker가_일시_장애면_503이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", null);
    BROKER.reply(reportsPath(project), 429, "application/json", "{}");

    // when
    ResultActions result = getAs(me, url(project));

    // then
    expectProblem(result, 503, "COMMON-009");
  }

  private void notify(UUID project, String type, String field, UUID target, String timeField)
      throws Exception {
    String event =
        "{\"eventId\":\""
            + UUID.randomUUID()
            + "\",\"eventType\":\""
            + type
            + "\",\"aggregateId\":\""
            + project
            + "\",\"occurredAt\":\"2026-12-03T00:00:00Z\",\"payload\":{\"projectId\":\""
            + project
            + "\",\""
            + field
            + "\":\""
            + target
            + "\",\""
            + timeField
            + "\":\"2026-12-03T00:00:00Z\"}}";
    mockMvc
        .perform(
            post("/api/v1/internal/broker/events")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + BROKER_EVENT_TOKEN)
                .contentType(MediaType.APPLICATION_JSON)
                .content(event))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("APPLIED"));
  }

  private ResultActions submit(long userId, UUID project, String key, String requestBody)
      throws Exception {
    return postJson(userId, url(project), key, requestBody);
  }

  private static String url(UUID project) {
    return "/api/v1/projects/" + project + "/performance-reports";
  }

  private static String reportsPath(UUID project) {
    return INTERNAL + "projects/" + project + "/performance-reports";
  }

  private static String report(List<UUID> documents) {
    return "{\"periodStart\":\"2026-10-01\",\"periodEnd\":\"2026-10-31\",\"summary\":\"10월 매출\","
        + "\"documentIds\":["
        + String.join(",", documents.stream().map(id -> "\"" + id + "\"").toList())
        + "]}";
  }
}
