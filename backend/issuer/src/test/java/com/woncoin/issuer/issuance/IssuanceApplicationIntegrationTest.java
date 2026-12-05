package com.woncoin.issuer.issuance;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.issuer.global.support.IssuerApiTestSupport;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.ResultActions;

// 발행 신청(CEO-009)과 Broker의 신청 결과 받기(ISSUANCE_APPLICATION_DECIDED). Broker를 부르지 않고 Issuer DB만 본다.
class IssuanceApplicationIntegrationTest extends IssuerApiTestSupport {

  private static final String MAX_UINT256 =
      "115792089237316195423570985008687907853269984665640564039457584007913129639935";

  @Test
  void 승인된_사업의_지금_심사로_신청하면_201이고_신청_ID와_편지가_저장된다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID company = createCompany(me);
    UUID review = UUID.randomUUID();
    UUID project = createProject(company, "APPROVED", review);

    // when
    ResultActions result = apply(me, project, "key-1", request(review, MAX_UINT256, "10000"));

    // then
    result.andExpect(status().isCreated());
    Map<String, Object> response = JsonPath.read(body(result), "$");
    assertThat(response)
        .containsOnlyKeys("applicationId", "status")
        .containsEntry("status", "SUBMITTED");
    UUID applicationId = UUID.fromString((String) response.get("applicationId"));
    assertThat(projectRow(project))
        .containsEntry("status", "APPROVED")
        .containsEntry("issuance_application_id", applicationId);
    Map<String, Object> outbox = outboxes().getFirst();
    assertThat(outboxes()).hasSize(1);
    assertThat(outbox)
        .containsEntry("event_type", "ISSUANCE_APPLICATION_SUBMITTED")
        .containsEntry("aggregate_id", project.toString());
    assertThat(JsonPath.<Map<String, Object>>read((String) outbox.get("payload"), "$"))
        .containsExactlyInAnyOrderEntriesOf(
            Map.of(
                "applicationId", applicationId.toString(),
                "reviewId", review.toString(),
                "projectId", project.toString(),
                "companyId", company.toString(),
                "desiredQuantity", MAX_UINT256,
                "desiredUnitPrice", "10000"));
  }

  @Test
  void 같은_키_같은_본문을_다시_보내면_처음_응답이고_편지는_한_통이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID review = UUID.randomUUID();
    UUID project = createProject(createCompany(me), "APPROVED", review);
    String first = body(apply(me, project, "key-1", request(review, "100", "10000")));

    // when
    ResultActions retry = apply(me, project, "key-1", request(review, "100", "10000"));

    // then
    retry.andExpect(status().isCreated()).andExpect(content().json(first, JsonCompareMode.STRICT));
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
  }

  @Test
  void 같은_키에_다른_본문이면_409_COMMON_006이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID review = UUID.randomUUID();
    UUID project = createProject(createCompany(me), "APPROVED", review);
    apply(me, project, "key-1", request(review, "100", "10000")).andExpect(status().isCreated());

    // when
    ResultActions result = apply(me, project, "key-1", request(review, "200", "10000"));

    // then
    expectProblem(result, 409, "COMMON-006");
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
  }

  @Test
  void 이미_신청한_사업을_새_키로_다시_신청하면_422_COMMON_007이고_편지는_한_통이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID review = UUID.randomUUID();
    UUID project = createProject(createCompany(me), "APPROVED", review);
    apply(me, project, "key-1", request(review, "100", "10000")).andExpect(status().isCreated());
    Object applicationId = projectRow(project).get("issuance_application_id");

    // when
    ResultActions result = apply(me, project, "key-2", request(review, "100", "10000"));

    // then
    expectProblem(result, 422, "COMMON-007");
    assertThat(projectRow(project)).containsEntry("issuance_application_id", applicationId);
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
    assertThat(count("issuer.idempotency_records")).isEqualTo(1);
  }

  @Test
  void 서로_다른_멤버가_다른_키로_동시에_신청하면_하나만_201이고_편지는_한_통이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    long colleague = createUser("ceo02", "ACTIVE");
    UUID company = createCompany(me);
    addMember(company, colleague);
    UUID review = UUID.randomUUID();
    UUID project = createProject(company, "APPROVED", review);

    // when
    List<ResultActions> results =
        concurrently(
            List.of(
                () -> apply(me, project, "key-1", request(review, "100", "10000")),
                () -> apply(colleague, project, "key-2", request(review, "100", "10000"))));

    // then
    assertThat(results)
        .extracting(result -> result.andReturn().getResponse().getStatus())
        .containsExactlyInAnyOrder(201, 422);
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
    assertThat(projectRow(project).get("issuance_application_id")).isNotNull();
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "DRAFT",
        "SUBMITTED",
        "UNDER_REVIEW",
        "SUPPLEMENT_REQUIRED",
        "REJECTED",
        "IN_PROGRESS"
      })
  void 승인되지_않은_사업은_422_COMMON_007이고_편지와_멱등_기록이_없다(String current) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID review = UUID.randomUUID();
    UUID project = createProject(createCompany(me), current, review);

    // when
    ResultActions result = apply(me, project, "key-1", request(review, "100", "10000"));

    // then
    expectProblem(result, 422, "COMMON-007");
    assertThat(count("issuer.integration_outboxes")).isZero();
    assertThat(count("issuer.idempotency_records")).isZero();
  }

  @Test
  void 지금_심사가_아닌_reviewId면_422_COMMON_007이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", UUID.randomUUID());

    // when
    ResultActions result = apply(me, project, "key-1", request(UUID.randomUUID(), "100", "10000"));

    // then
    expectProblem(result, 422, "COMMON-007");
    assertThat(projectRow(project)).containsEntry("issuance_application_id", null);
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @Test
  void 남의_사업과_없는_사업은_같은_404_COMMON_004다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    long other = createUser("ceo02", "ACTIVE");
    UUID review = UUID.randomUUID();
    UUID foreign = createProject(createCompany(other), "APPROVED", review);

    // when
    ResultActions foreignResult = apply(me, foreign, "key-1", request(review, "100", "10000"));
    ResultActions missing = apply(me, UUID.randomUUID(), "key-2", request(review, "100", "10000"));

    // then
    expectProblem(foreignResult, 404, "COMMON-004");
    expectProblem(missing, 404, "COMMON-004");
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @Test
  void 비활성_사용자는_403_AUTH_002이고_없는_사용자는_401_AUTH_004다() throws Exception {
    // given
    long inactive = createUser("ceo01", "INACTIVE");
    UUID review = UUID.randomUUID();
    UUID project = createProject(createCompany(inactive), "APPROVED", review);

    // when
    ResultActions blocked = apply(inactive, project, "key-1", request(review, "100", "10000"));
    ResultActions missing = apply(999L, project, "key-2", request(review, "100", "10000"));

    // then
    expectProblem(blocked, 403, "AUTH-002");
    expectProblem(missing, 401, "AUTH-004");
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "{\"desiredQuantity\":\"1\",\"desiredUnitPrice\":\"1\"}",
        "{\"reviewId\":\"00000000-0000-4000-8000-000000000001\",\"desiredUnitPrice\":\"1\"}",
        "{\"reviewId\":\"00000000-0000-4000-8000-000000000001\",\"desiredQuantity\":1,\"desiredUnitPrice\":\"1\"}",
        "{\"reviewId\":\"00000000-0000-4000-8000-000000000001\",\"desiredQuantity\":\"0\",\"desiredUnitPrice\":\"1\"}",
        "{\"reviewId\":\"00000000-0000-4000-8000-000000000001\",\"desiredQuantity\":\"01\",\"desiredUnitPrice\":\"1\"}",
        "{\"reviewId\":\"00000000-0000-4000-8000-000000000001\",\"desiredQuantity\":\"1.5\",\"desiredUnitPrice\":\"1\"}",
        "{\"reviewId\":\"00000000-0000-4000-8000-000000000001\",\"desiredQuantity\":\"115792089237316195423570985008687907853269984665640564039457584007913129639936\",\"desiredUnitPrice\":\"1\"}",
        "{\"reviewId\":\"00000000-0000-4000-8000-000000000001\",\"desiredQuantity\":\"1\",\"desiredUnitPrice\":\"0\"}",
        "{\"reviewId\":\"00000000-0000-4000-8000-000000000001\",\"desiredQuantity\":\"1\",\"desiredUnitPrice\":\"10000000000000000000\"}",
        "{\"reviewId\":\"00000000-0000-4000-8000-000000000001\",\"desiredQuantity\":\"1\",\"desiredUnitPrice\":-1}"
      })
  void 본문_형식이_틀리면_400_COMMON_001이다(String requestBody) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", UUID.randomUUID());

    // when
    ResultActions result = apply(me, project, "key-1", requestBody);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @Test
  void 멱등_키가_없으면_400_COMMON_001이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID review = UUID.randomUUID();
    UUID project = createProject(createCompany(me), "APPROVED", review);

    // when
    ResultActions result = apply(me, project, null, request(review, "100", "10000"));

    // then
    expectProblem(result, 400, "COMMON-001");
  }

  @Test
  void 편지_저장이_실패하면_신청_ID와_멱등_기록도_롤백된다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID review = UUID.randomUUID();
    UUID project = createProject(createCompany(me), "APPROVED", review);

    // when
    ResultActions failed =
        failingOutboxInserts(() -> apply(me, project, "key-1", request(review, "100", "10000")));

    // then
    expectProblem(failed, 500, "COMMON-999");
    assertThat(projectRow(project)).containsEntry("issuance_application_id", null);
    assertThat(count("issuer.idempotency_records")).isZero();
  }

  @Test
  void 반려_결과를_받은_뒤_새_키로_다시_신청하면_201이고_새_신청_ID로_편지가_두_통이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID review = UUID.randomUUID();
    UUID project = createProject(createCompany(me), "APPROVED", review);
    UUID first = applicationOf(apply(me, project, "key-1", request(review, "100", "10000")));
    receiveDecision(UUID.randomUUID(), project, first, "REJECTED", "\"서류 보완\"")
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("APPLIED"));

    // when
    ResultActions result = apply(me, project, "key-2", request(review, "100", "10000"));

    // then
    result.andExpect(status().isCreated());
    UUID second = applicationOf(result);
    assertThat(second).isNotEqualTo(first);
    assertThat(projectRow(project)).containsEntry("issuance_application_id", second);
    assertThat(outboxes())
        .extracting(
            outbox -> JsonPath.<String>read((String) outbox.get("payload"), "$.applicationId"))
        .containsExactly(first.toString(), second.toString());
  }

  @Test
  void 취소_결과를_받으면_신청_ID가_비워지고_새_키로_다시_신청하면_201이고_새_신청_ID다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID review = UUID.randomUUID();
    UUID project = createProject(createCompany(me), "APPROVED", review);
    UUID first = applicationOf(apply(me, project, "key-1", request(review, "100", "10000")));
    receiveDecision(UUID.randomUUID(), project, first, "CANCELLED", "\"CONTRACT_REJECTED\"")
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("APPLIED"));
    assertThat(projectRow(project)).containsEntry("issuance_application_id", null);

    // when
    ResultActions result = apply(me, project, "key-2", request(review, "100", "10000"));

    // then
    result.andExpect(status().isCreated());
    UUID second = applicationOf(result);
    assertThat(second).isNotEqualTo(first);
    assertThat(projectRow(project)).containsEntry("issuance_application_id", second);
  }

  @Test
  void 같은_eventId의_신청_결과가_두_번_오면_두_번째는_DUPLICATE다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID review = UUID.randomUUID();
    UUID project = createProject(createCompany(me), "APPROVED", review);
    UUID application = applicationOf(apply(me, project, "key-1", request(review, "100", "10000")));
    UUID eventId = UUID.randomUUID();
    receiveDecision(eventId, project, application, "REJECTED", "\"서류 보완\"")
        .andExpect(status().isOk());

    // when
    ResultActions result = receiveDecision(eventId, project, application, "REJECTED", "\"서류 보완\"");

    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"eventId\":\"" + eventId + "\",\"outcome\":\"DUPLICATE\"}",
                    JsonCompareMode.STRICT));
    assertThat(projectRow(project)).containsEntry("issuance_application_id", null);
    assertThat(count("issuer.integration_inboxes")).isEqualTo(1);
  }

  @ParameterizedTest
  @ValueSource(strings = {"APPROVED", "REJECTED", "CANCELLED"})
  void 지금_신청이_아닌_applicationId의_결과는_IGNORED이고_지금_신청을_유지한다(String decision) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID review = UUID.randomUUID();
    UUID project = createProject(createCompany(me), "APPROVED", review);
    UUID current = applicationOf(apply(me, project, "key-1", request(review, "100", "10000")));

    // when
    ResultActions result =
        receiveDecision(UUID.randomUUID(), project, UUID.randomUUID(), decision, "\"낡은 결과\"");

    // then
    result.andExpect(status().isOk()).andExpect(jsonPath("$.outcome").value("IGNORED"));
    assertThat(projectRow(project)).containsEntry("issuance_application_id", current);
    assertThat(count("issuer.integration_inboxes")).isEqualTo(1);
  }

  @Test
  void 없는_사업의_신청_결과는_IGNORED이고_inbox에만_남는다() throws Exception {
    // given
    UUID project = UUID.randomUUID();

    // when
    ResultActions result =
        receiveDecision(UUID.randomUUID(), project, UUID.randomUUID(), "REJECTED", "\"사유\"");

    // then
    result.andExpect(status().isOk()).andExpect(jsonPath("$.outcome").value("IGNORED"));
    assertThat(count("issuer.integration_inboxes")).isEqualTo(1);
  }

  @Test
  void 승인_결과를_받으면_APPLIED이고_신청_ID를_유지해_다시_신청하면_422다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID review = UUID.randomUUID();
    UUID project = createProject(createCompany(me), "APPROVED", review);
    UUID application = applicationOf(apply(me, project, "key-1", request(review, "100", "10000")));
    receiveDecision(UUID.randomUUID(), project, application, "APPROVED", null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("APPLIED"));

    // when
    ResultActions result = apply(me, project, "key-2", request(review, "100", "10000"));

    // then
    expectProblem(result, 422, "COMMON-007");
    assertThat(projectRow(project)).containsEntry("issuance_application_id", application);
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
  }

  @ParameterizedTest
  @CsvSource(
      delimiter = '|',
      value = {
        "REJECTED|",
        "REJECTED|\"\"",
        "REJECTED|\"  \"",
        "CANCELLED|",
        "CANCELLED|\"  \"",
        "HOLD|\"사유\"",
        "|\"사유\""
      })
  void 반려_사유가_없거나_decision이_틀리면_400_COMMON_001이고_inbox에_남지_않는다(String decision, String reason)
      throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID review = UUID.randomUUID();
    UUID project = createProject(createCompany(me), "APPROVED", review);
    UUID application = applicationOf(apply(me, project, "key-1", request(review, "100", "10000")));

    // when
    ResultActions result =
        receiveDecision(UUID.randomUUID(), project, application, decision, reason);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertThat(count("issuer.integration_inboxes")).isZero();
    assertThat(projectRow(project)).containsEntry("issuance_application_id", application);
  }

  private ResultActions apply(long userId, UUID project, String key, String requestBody)
      throws Exception {
    return postJson(
        userId, "/api/v1/projects/" + project + "/issuance-applications", key, requestBody);
  }

  private static String request(UUID review, String quantity, String unitPrice) {
    return "{\"reviewId\":\""
        + review
        + "\",\"desiredQuantity\":\""
        + quantity
        + "\",\"desiredUnitPrice\":\""
        + unitPrice
        + "\"}";
  }

  private static UUID applicationOf(ResultActions result) throws Exception {
    return UUID.fromString(JsonPath.read(body(result), "$.applicationId"));
  }

  // decision·reason은 JSON 값 그대로 넣는다. null이면 필드를 뺀다.
  private ResultActions receiveDecision(
      UUID eventId, UUID project, UUID application, String decision, String reason)
      throws Exception {
    String payload =
        "{\"applicationId\":\""
            + application
            + "\",\"projectId\":\""
            + project
            + "\""
            + (decision == null ? "" : ",\"decision\":\"" + decision + "\"")
            + (reason == null ? "" : ",\"reason\":" + reason)
            + ",\"decidedAt\":\"2026-12-05T00:00:00Z\"}";
    String event =
        "{\"eventId\":\""
            + eventId
            + "\",\"eventType\":\"ISSUANCE_APPLICATION_DECIDED\",\"aggregateId\":\""
            + project
            + "\",\"occurredAt\":\"2026-12-05T00:00:00Z\",\"payload\":"
            + payload
            + "}";
    return mockMvc.perform(
        post("/api/v1/internal/broker/events")
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + BROKER_EVENT_TOKEN)
            .contentType(MediaType.APPLICATION_JSON)
            .content(event));
  }
}
