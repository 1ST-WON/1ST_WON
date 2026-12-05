package com.woncoin.issuer.issuance;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.issuer.global.client.FakeBroker;
import com.woncoin.issuer.global.support.IssuerApiTestSupport;
import com.woncoin.issuer.global.support.TestClock;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.ResultActions;

// 계약 조회(CEO-010)와 계약 동의(CEO-011). 계약은 Broker에만 있어 가짜 Broker 응답으로 확인한다.
class ContractIntegrationTest extends IssuerApiTestSupport {

  private static final UUID CONTRACT = UUID.fromString("c0000000-0000-4000-8000-000000000001");
  private static final Instant NOW = Instant.parse("2026-12-04T01:02:03.456789Z");

  @Test
  void 멤버는_사업의_현재_계약을_200으로_받고_Broker에_사업_헤더를_보낸다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", UUID.randomUUID());
    BROKER.json(contractsPath(project), contract(CONTRACT, 2, "PROPOSED"));

    // when
    ResultActions result = getAs(me, "/api/v1/projects/" + project + "/contracts");

    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"contractId\":\""
                        + CONTRACT
                        + "\",\"version\":2,\"terms\":null,\"status\":\"PROPOSED\",\"acceptedAt\":null}",
                    JsonCompareMode.STRICT));
    assertThat(BROKER.requests())
        .extracting(FakeBroker.Recorded::path, FakeBroker.Recorded::projectHeader)
        .containsExactly(tuple(contractsPath(project), project.toString()));
  }

  @Test
  void 거절이_반영된_뒤_재신청_전에는_거절한_계약이_REJECTED로_조회된다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", UUID.randomUUID());
    BROKER.json(contractsPath(project), contract(CONTRACT, 2, "REJECTED"));

    // when
    ResultActions result = getAs(me, "/api/v1/projects/" + project + "/contracts");

    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"contractId\":\""
                        + CONTRACT
                        + "\",\"version\":2,\"terms\":null,\"status\":\"REJECTED\",\"acceptedAt\":null}",
                    JsonCompareMode.STRICT));
  }

  @ParameterizedTest
  @ValueSource(strings = {"acceptances", "rejections"})
  void 재신청의_새_계약은_version_0이어도_동의와_거절이_202다(String action) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", UUID.randomUUID());
    stubContract(project, contract(CONTRACT, 0, "PROPOSED"));

    // when
    ResultActions result =
        postJson(me, "/api/v1/contracts/" + CONTRACT + "/" + action, "key-1", "{\"version\":0}");

    // then
    result.andExpect(status().isAccepted()).andExpect(jsonPath("$.version").value(0));
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
  }

  @Test
  void 계약이_없으면_Broker_404를_그대로_404_COMMON_004로_준다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", UUID.randomUUID());

    // when
    ResultActions result = getAs(me, "/api/v1/projects/" + project + "/contracts");

    // then
    expectProblem(result, 404, "COMMON-004");
  }

  @Test
  void 계약_조회에서_남의_사업과_없는_사업은_404이고_Broker를_부르지_않는다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID foreign = createProject(createCompany(createUser("ceo02", "ACTIVE")), "APPROVED", null);

    // when
    ResultActions foreignResult = getAs(me, "/api/v1/projects/" + foreign + "/contracts");
    ResultActions missing = getAs(me, "/api/v1/projects/" + UUID.randomUUID() + "/contracts");

    // then
    expectProblem(foreignResult, 404, "COMMON-004");
    expectProblem(missing, 404, "COMMON-004");
    assertThat(BROKER.requests()).isEmpty();
  }

  @Test
  void 계약_조회에서_비활성은_403이고_없는_사용자는_401이며_Broker를_부르지_않는다() throws Exception {
    // given
    long inactive = createUser("ceo01", "INACTIVE");
    UUID project = createProject(createCompany(inactive), "APPROVED", null);

    // when
    ResultActions blocked = getAs(inactive, "/api/v1/projects/" + project + "/contracts");
    ResultActions missing = getAs(999L, "/api/v1/projects/" + project + "/contracts");

    // then
    expectProblem(blocked, 403, "AUTH-002");
    expectProblem(missing, 401, "AUTH-004");
    assertThat(BROKER.requests()).isEmpty();
  }

  @Test
  void 계약_조회에서_Broker가_일시_장애면_503_COMMON_009다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", null);
    BROKER.reply(contractsPath(project), 503, "application/json", "{}");

    // when
    ResultActions result = getAs(me, "/api/v1/projects/" + project + "/contracts");

    // then
    expectProblem(result, 503, "COMMON-009");
  }

  @Test
  void 현재_제안_계약의_같은_버전에_동의하면_202이고_동의_편지가_저장된다() throws Exception {
    // given
    TestClock.INSTANCE.pin(NOW);
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", UUID.randomUUID());
    stubContract(project, contract(CONTRACT, 2, "PROPOSED"));

    // when
    ResultActions result = accept(me, CONTRACT, "key-1", "{\"version\":2}");

    // then
    result
        .andExpect(status().isAccepted())
        .andExpect(
            content()
                .json(
                    "{\"contractId\":\""
                        + CONTRACT
                        + "\",\"version\":2,\"terms\":null,\"status\":\"PROPOSED\",\"acceptedAt\":null}",
                    JsonCompareMode.STRICT));
    assertThat(outboxes()).hasSize(1);
    Map<String, Object> outbox = outboxes().getFirst();
    assertThat(outbox)
        .containsEntry("event_type", "CONTRACT_ACCEPTED")
        .containsEntry("aggregate_id", project.toString());
    assertThat(JsonPath.<Map<String, Object>>read((String) outbox.get("payload"), "$"))
        .containsExactlyInAnyOrderEntriesOf(
            Map.of(
                "contractId", CONTRACT.toString(),
                "projectId", project.toString(),
                "version", 2,
                "acceptedBy", String.valueOf(me),
                "acceptedAt", NOW.toString()));
    assertThat(BROKER.requests())
        .extracting(FakeBroker.Recorded::path, FakeBroker.Recorded::projectHeader)
        .containsExactly(
            tuple(INTERNAL + "contracts/" + CONTRACT + "/project", null),
            tuple(contractsPath(project), project.toString()));
  }

  @Test
  void 같은_키로_다시_보내면_Broker_상태가_바뀌어도_처음_응답이고_편지는_한_통이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", UUID.randomUUID());
    stubContract(project, contract(CONTRACT, 2, "PROPOSED"));
    String first = body(accept(me, CONTRACT, "key-1", "{\"version\":2}"));
    stubContract(project, contract(CONTRACT, 2, "ACCEPTED"));

    // when
    ResultActions retry = accept(me, CONTRACT, "key-1", "{\"version\":2}");

    // then
    retry.andExpect(status().isAccepted()).andExpect(content().json(first, JsonCompareMode.STRICT));
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
  }

  @Test
  void 같은_키에_다른_버전이면_409_COMMON_006이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", UUID.randomUUID());
    stubContract(project, contract(CONTRACT, 2, "PROPOSED"));
    accept(me, CONTRACT, "key-1", "{\"version\":2}").andExpect(status().isAccepted());

    // when
    ResultActions result = accept(me, CONTRACT, "key-1", "{\"version\":3}");

    // then
    expectProblem(result, 409, "COMMON-006");
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
  }

  @Test
  void 버전이_다르면_409_COMMON_005이고_편지와_멱등_기록이_없다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", UUID.randomUUID());
    stubContract(project, contract(CONTRACT, 3, "PROPOSED"));

    // when
    ResultActions result = accept(me, CONTRACT, "key-1", "{\"version\":2}");

    // then
    expectProblem(result, 409, "COMMON-005");
    assertThat(count("issuer.integration_outboxes")).isZero();
    assertThat(count("issuer.idempotency_records")).isZero();
  }

  @ParameterizedTest
  @ValueSource(strings = {"ACCEPTED", "SUPERSEDED"})
  void 제안_상태가_아니면_409_COMMON_005다(String current) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", UUID.randomUUID());
    stubContract(project, contract(CONTRACT, 2, current));

    // when
    ResultActions result = accept(me, CONTRACT, "key-1", "{\"version\":2}");

    // then
    expectProblem(result, 409, "COMMON-005");
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @Test
  void 경로의_계약이_사업의_현재_계약이_아니면_409_COMMON_005다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", UUID.randomUUID());
    BROKER.json(INTERNAL + "contracts/" + CONTRACT + "/project", scope(project));
    BROKER.json(contractsPath(project), contract(UUID.randomUUID(), 2, "PROPOSED"));

    // when
    ResultActions result = accept(me, CONTRACT, "key-1", "{\"version\":2}");

    // then
    expectProblem(result, 409, "COMMON-005");
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @Test
  void 남의_사업_계약과_없는_계약은_같은_404이고_계약_조회는_하지_않는다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID foreign = createProject(createCompany(createUser("ceo02", "ACTIVE")), "APPROVED", null);
    BROKER.json(INTERNAL + "contracts/" + CONTRACT + "/project", scope(foreign));

    // when
    ResultActions foreignResult = accept(me, CONTRACT, "key-1", "{\"version\":2}");
    ResultActions missing = accept(me, UUID.randomUUID(), "key-2", "{\"version\":2}");

    // then
    expectProblem(foreignResult, 404, "COMMON-004");
    expectProblem(missing, 404, "COMMON-004");
    assertThat(BROKER.requests())
        .extracting(FakeBroker.Recorded::path)
        .noneMatch(path -> path.endsWith("/contracts"));
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @Test
  void 동의에서_비활성은_403이고_없는_사용자는_401이며_Broker를_부르지_않는다() throws Exception {
    // given
    long inactive = createUser("ceo01", "INACTIVE");

    // when
    ResultActions blocked = accept(inactive, CONTRACT, "key-1", "{\"version\":2}");
    ResultActions missing = accept(999L, CONTRACT, "key-2", "{\"version\":2}");

    // then
    expectProblem(blocked, 403, "AUTH-002");
    expectProblem(missing, 401, "AUTH-004");
    assertThat(BROKER.requests()).isEmpty();
  }

  @Test
  void 동의_전_계약_확인에서_Broker가_일시_장애면_503이고_편지와_멱등_기록이_없다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", UUID.randomUUID());
    BROKER.json(INTERNAL + "contracts/" + CONTRACT + "/project", scope(project));
    BROKER.reply(contractsPath(project), 503, "application/json", "{}");

    // when
    ResultActions result = accept(me, CONTRACT, "key-1", "{\"version\":2}");

    // then
    expectProblem(result, 503, "COMMON-009");
    assertThat(count("issuer.integration_outboxes")).isZero();
    assertThat(count("issuer.idempotency_records")).isZero();
  }

  @ParameterizedTest
  @ValueSource(strings = {"{}", "{\"version\":null}", "{\"version\":\"2\"}", "{\"version\":-1}"})
  void 동의_본문_형식이_틀리면_400_COMMON_001이고_Broker를_부르지_않는다(String requestBody) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");

    // when
    ResultActions result = accept(me, CONTRACT, "key-1", requestBody);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertThat(BROKER.requests()).isEmpty();
  }

  @Test
  void 현재_제안_계약의_같은_버전을_거절하면_202이고_거절_편지가_저장된다() throws Exception {
    // given
    TestClock.INSTANCE.pin(NOW);
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", UUID.randomUUID());
    stubContract(project, contract(CONTRACT, 2, "PROPOSED"));

    // when
    ResultActions result =
        reject(me, CONTRACT, "key-1", "{\"version\":2,\"reason\":\"단가 조건 재협의\"}");

    // then
    result
        .andExpect(status().isAccepted())
        .andExpect(
            content()
                .json(
                    "{\"contractId\":\"" + CONTRACT + "\",\"version\":2,\"status\":\"PROPOSED\"}",
                    JsonCompareMode.STRICT));
    assertThat(outboxes()).hasSize(1);
    Map<String, Object> outbox = outboxes().getFirst();
    assertThat(outbox)
        .containsEntry("event_type", "CONTRACT_REJECTED")
        .containsEntry("aggregate_id", project.toString());
    assertThat(JsonPath.<Map<String, Object>>read((String) outbox.get("payload"), "$"))
        .containsExactlyInAnyOrderEntriesOf(
            Map.of(
                "contractId", CONTRACT.toString(),
                "projectId", project.toString(),
                "version", 2,
                "rejectedBy", String.valueOf(me),
                "rejectedAt", NOW.toString(),
                "reason", "단가 조건 재협의"));
  }

  @Test
  void 사유_없이_거절하면_편지의_reason은_null이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", UUID.randomUUID());
    stubContract(project, contract(CONTRACT, 2, "PROPOSED"));

    // when
    ResultActions result = reject(me, CONTRACT, "key-1", "{\"version\":2}");

    // then
    result.andExpect(status().isAccepted());
    assertThat(
            JsonPath.<Map<String, Object>>read((String) outboxes().getFirst().get("payload"), "$"))
        .containsEntry("reason", null);
  }

  @Test
  void 거절을_같은_키로_다시_보내면_Broker_상태가_바뀌어도_처음_응답이고_편지는_한_통이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", UUID.randomUUID());
    stubContract(project, contract(CONTRACT, 2, "PROPOSED"));
    String first = body(reject(me, CONTRACT, "key-1", "{\"version\":2,\"reason\":\"사유\"}"));
    stubContract(project, contract(CONTRACT, 2, "REJECTED"));

    // when
    ResultActions retry = reject(me, CONTRACT, "key-1", "{\"version\":2,\"reason\":\"사유\"}");

    // then
    retry.andExpect(status().isAccepted()).andExpect(content().json(first, JsonCompareMode.STRICT));
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
  }

  @Test
  void 거절에서_같은_키에_다른_사유면_409_COMMON_006이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", UUID.randomUUID());
    stubContract(project, contract(CONTRACT, 2, "PROPOSED"));
    reject(me, CONTRACT, "key-1", "{\"version\":2,\"reason\":\"사유\"}")
        .andExpect(status().isAccepted());

    // when
    ResultActions result = reject(me, CONTRACT, "key-1", "{\"version\":2,\"reason\":\"다른 사유\"}");

    // then
    expectProblem(result, 409, "COMMON-006");
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
  }

  @ParameterizedTest
  @CsvSource({
    "true,3,PROPOSED",
    "true,2,ACCEPTED",
    "true,2,SUPERSEDED",
    "true,2,REJECTED",
    "false,2,PROPOSED"
  })
  void 거절할_계약이_현재_제안_계약의_같은_버전이_아니면_409_COMMON_005이고_편지와_멱등_기록이_없다(
      boolean current, int version, String state) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", UUID.randomUUID());
    stubContract(project, contract(current ? CONTRACT : UUID.randomUUID(), version, state));

    // when
    ResultActions result = reject(me, CONTRACT, "key-1", "{\"version\":2}");

    // then
    expectProblem(result, 409, "COMMON-005");
    assertThat(count("issuer.integration_outboxes")).isZero();
    assertThat(count("issuer.idempotency_records")).isZero();
  }

  @Test
  void 거절에서_남의_사업_계약과_없는_계약은_같은_404이고_계약_조회는_하지_않는다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID foreign = createProject(createCompany(createUser("ceo02", "ACTIVE")), "APPROVED", null);
    BROKER.json(INTERNAL + "contracts/" + CONTRACT + "/project", scope(foreign));

    // when
    ResultActions foreignResult = reject(me, CONTRACT, "key-1", "{\"version\":2}");
    ResultActions missing = reject(me, UUID.randomUUID(), "key-2", "{\"version\":2}");

    // then
    expectProblem(foreignResult, 404, "COMMON-004");
    expectProblem(missing, 404, "COMMON-004");
    assertThat(BROKER.requests())
        .extracting(FakeBroker.Recorded::path)
        .noneMatch(path -> path.endsWith("/contracts"));
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @Test
  void 거절에서_비활성은_403이고_없는_사용자는_401이며_Broker를_부르지_않는다() throws Exception {
    // given
    long inactive = createUser("ceo01", "INACTIVE");

    // when
    ResultActions blocked = reject(inactive, CONTRACT, "key-1", "{\"version\":2}");
    ResultActions missing = reject(999L, CONTRACT, "key-2", "{\"version\":2}");

    // then
    expectProblem(blocked, 403, "AUTH-002");
    expectProblem(missing, 401, "AUTH-004");
    assertThat(BROKER.requests()).isEmpty();
  }

  @Test
  void 거절_전_계약_확인에서_Broker가_일시_장애면_503이고_편지와_멱등_기록이_없다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", UUID.randomUUID());
    BROKER.json(INTERNAL + "contracts/" + CONTRACT + "/project", scope(project));
    BROKER.reply(contractsPath(project), 503, "application/json", "{}");

    // when
    ResultActions result = reject(me, CONTRACT, "key-1", "{\"version\":2}");

    // then
    expectProblem(result, 503, "COMMON-009");
    assertThat(count("issuer.integration_outboxes")).isZero();
    assertThat(count("issuer.idempotency_records")).isZero();
  }

  @ParameterizedTest
  @MethodSource("invalidRejections")
  void 거절_본문_형식이_틀리면_400_COMMON_001이고_Broker를_부르지_않는다(String requestBody) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");

    // when
    ResultActions result = reject(me, CONTRACT, "key-1", requestBody);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertThat(BROKER.requests()).isEmpty();
  }

  static Stream<String> invalidRejections() {
    return Stream.of(
        "{}",
        "{\"version\":\"2\"}",
        "{\"version\":-1}",
        "{\"version\":2,\"reason\":\"\"}",
        "{\"version\":2,\"reason\":\"   \"}",
        "{\"version\":2,\"reason\":\"" + "가".repeat(501) + "\"}",
        "{\"version\":2,\"reason\":\"사유\\u0000\"}");
  }

  private ResultActions accept(long userId, UUID contract, String key, String requestBody)
      throws Exception {
    return postJson(userId, "/api/v1/contracts/" + contract + "/acceptances", key, requestBody);
  }

  private ResultActions reject(long userId, UUID contract, String key, String requestBody)
      throws Exception {
    return postJson(userId, "/api/v1/contracts/" + contract + "/rejections", key, requestBody);
  }

  private static void stubContract(UUID project, String contract) {
    BROKER.json(INTERNAL + "contracts/" + CONTRACT + "/project", scope(project));
    BROKER.json(contractsPath(project), contract);
  }

  private static String contractsPath(UUID project) {
    return INTERNAL + "projects/" + project + "/contracts";
  }

  private static String scope(UUID project) {
    return "{\"projectId\":\"" + project + "\"}";
  }

  private static String contract(UUID id, int version, String status) {
    return "{\"contractId\":\""
        + id
        + "\",\"version\":"
        + version
        + ",\"terms\":null,\"status\":\""
        + status
        + "\",\"acceptedAt\":null}";
  }
}
