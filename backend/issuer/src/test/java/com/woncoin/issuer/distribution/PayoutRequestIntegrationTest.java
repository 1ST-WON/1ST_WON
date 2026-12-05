package com.woncoin.issuer.distribution;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.issuer.global.client.FakeBroker;
import com.woncoin.issuer.global.support.IssuerApiTestSupport;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.ResultActions;

// 분배 지급 요청(CEO-024). 보내기 전에 Broker 회차 단건으로 CONFIRMED·버전을 확인한다.
class PayoutRequestIntegrationTest extends IssuerApiTestSupport {

  private static final UUID ROUND = UUID.fromString("d0000000-0000-4000-8000-000000000001");
  private static final String ROUND_PATH = INTERNAL + "distributions/" + ROUND;
  private static final String PROJECT_PATH = ROUND_PATH + "/project";

  @Test
  void 확정된_회차를_같은_버전으로_요청하면_202이고_지급_요청_편지가_저장된다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID company = createCompany(me);
    UUID project = createProject(company, "IN_PROGRESS", null);
    stubRound(project, "CONFIRMED", 4);

    // when
    ResultActions result = request(me, ROUND, "key-1", "{\"expectedVersion\":4}");

    // then
    result.andExpect(status().isAccepted());
    Map<String, Object> response = JsonPath.read(body(result), "$");
    assertThat(response)
        .containsOnlyKeys("payoutRequestId", "roundId", "status")
        .containsEntry("roundId", ROUND.toString())
        .containsEntry("status", "REQUESTED");
    String payoutRequestId = (String) response.get("payoutRequestId");
    assertThat(UUID.fromString(payoutRequestId)).isNotNull();
    assertThat(outboxes()).hasSize(1);
    Map<String, Object> outbox = outboxes().getFirst();
    assertThat(outbox)
        .containsEntry("event_type", "PAYOUT_REQUESTED")
        .containsEntry("aggregate_id", project.toString());
    assertThat(JsonPath.<Map<String, Object>>read((String) outbox.get("payload"), "$"))
        .containsExactlyInAnyOrderEntriesOf(
            Map.of(
                "payoutRequestId", payoutRequestId,
                "roundId", ROUND.toString(),
                "projectId", project.toString(),
                "expectedVersion", 4,
                "requestedBy", company.toString()));
    assertThat(
            ADMIN_JDBC.queryForMap(
                "SELECT round_id, expected_version, project_id FROM issuer.payout_requests"
                    + " WHERE payout_request_id = ?",
                UUID.fromString(payoutRequestId)))
        .containsEntry("round_id", ROUND)
        .containsEntry("expected_version", 4L)
        .containsEntry("project_id", project);
    assertThat(BROKER.requests())
        .extracting(FakeBroker.Recorded::path, FakeBroker.Recorded::projectHeader)
        .containsExactly(tuple(PROJECT_PATH, null), tuple(ROUND_PATH, project.toString()));
  }

  @Test
  void 같은_회차_같은_버전을_다른_멤버가_새_키로_요청하면_422_COMMON_007이고_편지는_한_통이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    long colleague = createUser("ceo02", "ACTIVE");
    UUID company = createCompany(me);
    addMember(company, colleague);
    UUID project = createProject(company, "IN_PROGRESS", null);
    stubRound(project, "CONFIRMED", 4);
    request(me, ROUND, "key-1", "{\"expectedVersion\":4}").andExpect(status().isAccepted());

    // when
    ResultActions mine = request(me, ROUND, "key-2", "{\"expectedVersion\":4}");
    ResultActions theirs = request(colleague, ROUND, "key-3", "{\"expectedVersion\":4}");

    // then
    expectProblem(mine, 422, "COMMON-007");
    expectProblem(theirs, 422, "COMMON-007");
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
    assertThat(count("issuer.payout_requests")).isEqualTo(1);
    assertThat(count("issuer.idempotency_records")).isEqualTo(1);
  }

  @Test
  void 서로_다른_멤버가_다른_키로_동시에_요청하면_하나만_202이고_편지는_한_통이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    long colleague = createUser("ceo02", "ACTIVE");
    UUID company = createCompany(me);
    addMember(company, colleague);
    UUID project = createProject(company, "IN_PROGRESS", null);
    stubRound(project, "CONFIRMED", 4);

    // when
    List<ResultActions> results =
        concurrently(
            List.of(
                () -> request(me, ROUND, "key-1", "{\"expectedVersion\":4}"),
                () -> request(colleague, ROUND, "key-2", "{\"expectedVersion\":4}")));

    // then
    assertThat(results)
        .extracting(result -> result.andReturn().getResponse().getStatus())
        .containsExactlyInAnyOrder(202, 422);
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
    assertThat(count("issuer.payout_requests")).isEqualTo(1);
  }

  @Test
  void 같은_회차라도_버전이_바뀌면_새_버전으로_다시_요청할_수_있다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "IN_PROGRESS", null);
    stubRound(project, "CONFIRMED", 4);
    request(me, ROUND, "key-1", "{\"expectedVersion\":4}").andExpect(status().isAccepted());
    stubRound(project, "CONFIRMED", 5);

    // when
    ResultActions result = request(me, ROUND, "key-2", "{\"expectedVersion\":5}");

    // then
    result.andExpect(status().isAccepted());
    assertThat(count("issuer.payout_requests")).isEqualTo(2);
    assertThat(count("issuer.integration_outboxes")).isEqualTo(2);
  }

  @Test
  void 분배_조회로_받은_버전으로_요청하고_버전이_바뀌면_409_뒤_다시_조회한_버전으로_성공한다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "IN_PROGRESS", null);
    UUID security = UUID.randomUUID();
    BROKER.json(
        INTERNAL + "securities/" + security + "/project", "{\"projectId\":\"" + project + "\"}");
    BROKER.json(INTERNAL + "securities/" + security + "/distributions", distributions(4));
    long seen = versionOf(getAs(me, "/api/v1/securities/" + security + "/distributions"));
    stubRound(project, "CONFIRMED", 5);
    BROKER.json(INTERNAL + "securities/" + security + "/distributions", distributions(5));

    // when
    ResultActions stale = request(me, ROUND, "key-1", "{\"expectedVersion\":" + seen + "}");
    long refreshed = versionOf(getAs(me, "/api/v1/securities/" + security + "/distributions"));
    ResultActions retried = request(me, ROUND, "key-2", "{\"expectedVersion\":" + refreshed + "}");

    // then
    assertThat(seen).isEqualTo(4);
    expectProblem(stale, 409, "COMMON-005");
    assertThat(refreshed).isEqualTo(5);
    retried.andExpect(status().isAccepted());
    assertThat(count("issuer.payout_requests")).isEqualTo(1);
  }

  @Test
  void 같은_키로_다시_보내면_회차가_바뀌어도_처음_응답이고_편지는_한_통이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "IN_PROGRESS", null);
    stubRound(project, "CONFIRMED", 4);
    String first = body(request(me, ROUND, "key-1", "{\"expectedVersion\":4}"));
    stubRound(project, "PAYING", 5);

    // when
    ResultActions retry = request(me, ROUND, "key-1", "{\"expectedVersion\":4}");

    // then
    retry.andExpect(status().isAccepted()).andExpect(content().json(first, JsonCompareMode.STRICT));
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
  }

  @Test
  void 같은_키에_다른_버전이면_409_COMMON_006이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "IN_PROGRESS", null);
    stubRound(project, "CONFIRMED", 4);
    request(me, ROUND, "key-1", "{\"expectedVersion\":4}").andExpect(status().isAccepted());

    // when
    ResultActions result = request(me, ROUND, "key-1", "{\"expectedVersion\":5}");

    // then
    expectProblem(result, 409, "COMMON-006");
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
  }

  @Test
  void 버전이_다르면_409_COMMON_005이고_편지와_멱등_기록이_없다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "IN_PROGRESS", null);
    stubRound(project, "CONFIRMED", 5);

    // when
    ResultActions result = request(me, ROUND, "key-1", "{\"expectedVersion\":4}");

    // then
    expectProblem(result, 409, "COMMON-005");
    assertThat(count("issuer.integration_outboxes")).isZero();
    assertThat(count("issuer.idempotency_records")).isZero();
    assertThat(count("issuer.payout_requests")).isZero();
  }

  @ParameterizedTest
  @ValueSource(strings = {"PENDING", "CALCULATED", "PAYING", "COMPLETED", "ON_HOLD"})
  void 확정_상태가_아니면_409_COMMON_005다(String current) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "IN_PROGRESS", null);
    stubRound(project, current, 4);

    // when
    ResultActions result = request(me, ROUND, "key-1", "{\"expectedVersion\":4}");

    // then
    expectProblem(result, 409, "COMMON-005");
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @Test
  void 남의_사업_회차와_없는_회차는_같은_404이고_회차_단건은_묻지_않는다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID foreign = createProject(createCompany(createUser("ceo02", "ACTIVE")), "IN_PROGRESS", null);
    BROKER.json(PROJECT_PATH, "{\"projectId\":\"" + foreign + "\"}");

    // when
    ResultActions foreignResult = request(me, ROUND, "key-1", "{\"expectedVersion\":4}");
    ResultActions missing = request(me, UUID.randomUUID(), "key-2", "{\"expectedVersion\":4}");

    // then
    expectProblem(foreignResult, 404, "COMMON-004");
    expectProblem(missing, 404, "COMMON-004");
    assertThat(BROKER.requests()).extracting(FakeBroker.Recorded::path).doesNotContain(ROUND_PATH);
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @Test
  void 비활성은_403이고_없는_사용자는_401이며_Broker를_부르지_않는다() throws Exception {
    // given
    long inactive = createUser("ceo01", "INACTIVE");

    // when
    ResultActions blocked = request(inactive, ROUND, "key-1", "{\"expectedVersion\":4}");
    ResultActions missing = request(999L, ROUND, "key-2", "{\"expectedVersion\":4}");

    // then
    expectProblem(blocked, 403, "AUTH-002");
    expectProblem(missing, 401, "AUTH-004");
    assertThat(BROKER.requests()).isEmpty();
  }

  @Test
  void 회차_확인에서_Broker가_일시_장애면_503이고_편지와_멱등_기록이_없다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "IN_PROGRESS", null);
    BROKER.json(PROJECT_PATH, "{\"projectId\":\"" + project + "\"}");
    BROKER.reply(ROUND_PATH, 502, "application/json", "{}");

    // when
    ResultActions result = request(me, ROUND, "key-1", "{\"expectedVersion\":4}");

    // then
    expectProblem(result, 503, "COMMON-009");
    assertThat(count("issuer.integration_outboxes")).isZero();
    assertThat(count("issuer.idempotency_records")).isZero();
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "{}",
        "{\"expectedVersion\":null}",
        "{\"expectedVersion\":\"4\"}",
        "{\"expectedVersion\":4.0}",
        "{\"expectedVersion\":-1}"
      })
  void 본문_형식이_틀리면_400_COMMON_001이고_Broker를_부르지_않는다(String requestBody) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");

    // when
    ResultActions result = request(me, ROUND, "key-1", requestBody);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertThat(BROKER.requests()).isEmpty();
  }

  private ResultActions request(long userId, UUID round, String key, String requestBody)
      throws Exception {
    return postJson(
        userId, "/api/v1/distributions/" + round + "/payout-requests", key, requestBody);
  }

  private static String distributions(long version) {
    return "{\"items\":[{\"roundId\":\""
        + ROUND
        + "\",\"status\":\"CONFIRMED\",\"recordAt\":\"2026-12-01T00:00:00Z\","
        + "\"totalPayableAmount\":\"1000\",\"paidAmount\":\"0\",\"version\":"
        + version
        + ",\"payoutRequestId\":null}],\"page\":0,\"size\":20,\"totalCount\":1}";
  }

  private static long versionOf(ResultActions result) throws Exception {
    return ((Number) JsonPath.read(body(result), "$.items[0].version")).longValue();
  }

  private static void stubRound(UUID project, String status, long version) {
    BROKER.json(PROJECT_PATH, "{\"projectId\":\"" + project + "\"}");
    BROKER.json(
        ROUND_PATH,
        "{\"roundId\":\""
            + ROUND
            + "\",\"status\":\""
            + status
            + "\",\"version\":"
            + version
            + "}");
  }
}
