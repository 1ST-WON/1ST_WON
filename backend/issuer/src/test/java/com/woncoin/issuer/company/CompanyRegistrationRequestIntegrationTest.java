package com.woncoin.issuer.company;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.issuer.global.support.IntegrationTestSupport;
import com.woncoin.issuer.global.support.TestClock;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

// 재신청(POST registration-requests)과 승인 상태 조회(CEO-001)를 함께 본다. 둘 다 issuer.companies의 심사 컬럼을 쓴다.
class CompanyRegistrationRequestIntegrationTest extends IntegrationTestSupport {

  private static final Instant OLD = Instant.parse("2026-12-01T00:00:00.123456Z");

  @Autowired private MockMvc mockMvc;
  @Autowired private JwtTokenProvider jwtTokenProvider;

  @Test
  void 반려된_기업을_재신청하면_202이고_PENDING으로_돌아가며_편지_한_통이_저장된다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID company = createCompany(me, "REJECTED", "재무제표 누락");

    // when
    ResultActions result = reapply(me, company, "key-1");

    // then
    result.andExpect(status().isAccepted());
    String body = body(result);
    Map<String, Object> response = JsonPath.read(body, "$");
    assertThat(response)
        .containsOnlyKeys("companyId", "status", "updatedAt")
        .containsEntry("companyId", company.toString())
        .containsEntry("status", "PENDING");
    Instant updatedAt = Instant.parse((String) response.get("updatedAt"));
    assertThat(updatedAt).isAfter(OLD);
    assertThat(company(company))
        .containsEntry("status", "PENDING")
        .containsEntry("review_reason", null)
        .containsEntry("status_changed_at", Timestamp.from(updatedAt));
    Map<String, Object> outbox = onlyOutbox();
    assertThat(outbox)
        .containsEntry("event_type", "COMPANY_REGISTRATION_REQUESTED")
        .containsEntry("aggregate_id", company.toString())
        .containsEntry("status", "PENDING");
    Map<String, Object> payload = JsonPath.read((String) outbox.get("payload"), "$");
    assertThat(payload)
        .containsOnlyKeys("companyId", "name", "businessNumber", "requestedAt")
        .containsEntry("companyId", company.toString())
        .containsEntry("name", "원코인")
        .containsEntry("requestedAt", response.get("updatedAt"));
  }

  @Test
  void 같은_키로_다시_보내면_처음_응답을_돌려주고_편지는_한_통이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID company = createCompany(me, "REJECTED", "사유");
    String first = body(reapply(me, company, "key-1").andExpect(status().isAccepted()));

    // when
    ResultActions retry = reapply(me, company, "key-1");

    // then
    retry.andExpect(status().isAccepted()).andExpect(content().json(first, JsonCompareMode.STRICT));
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
    assertThat(count("issuer.idempotency_records")).isEqualTo(1);
  }

  @Test
  void 같은_키를_다른_기업에_쓰면_409_COMMON_006이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID first = createCompany(me, "REJECTED", "사유");
    UUID second = createCompany(me, "REJECTED", "사유");
    reapply(me, first, "key-1").andExpect(status().isAccepted());

    // when
    ResultActions result = reapply(me, second, "key-1");

    // then
    expectProblem(result, 409, "COMMON-006");
    assertThat(company(second)).containsEntry("status", "REJECTED");
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
  }

  @ParameterizedTest
  @ValueSource(strings = {"PENDING", "APPROVED"})
  void 반려가_아닌_기업은_422_COMMON_007이고_편지와_멱등_기록이_없다(String current) throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID company = createCompany(me, current, null);

    // when
    ResultActions result = reapply(me, company, "key-1");

    // then
    expectProblem(result, 422, "COMMON-007");
    assertThat(company(company))
        .containsEntry("status", current)
        .containsEntry("status_changed_at", Timestamp.from(OLD));
    assertThat(count("issuer.integration_outboxes")).isZero();
    assertThat(count("issuer.idempotency_records")).isZero();
  }

  @Test
  void 남의_기업과_없는_기업은_같은_404_COMMON_004이고_편지가_없다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    long other = createUser("ceo02", "ACTIVE");
    UUID foreign = createCompany(other, "REJECTED", "사유");
    UUID missing = UUID.randomUUID();

    // when
    ResultActions foreignResult = reapply(me, foreign, "key-1");
    ResultActions missingResult = reapply(me, missing, "key-2");

    // then
    expectProblem(foreignResult, 404, "COMMON-004");
    expectProblem(missingResult, 404, "COMMON-004");
    assertThat(company(foreign)).containsEntry("status", "REJECTED");
    assertThat(count("issuer.integration_outboxes")).isZero();
    assertThat(count("issuer.idempotency_records")).isZero();
  }

  @Test
  void 비활성_사용자는_403_AUTH_002이고_편지가_없다() throws Exception {
    // given
    long me = createUser("ceo01", "INACTIVE");
    UUID company = createCompany(me, "REJECTED", "사유");

    // when
    ResultActions result = reapply(me, company, "key-1");

    // then
    expectProblem(result, 403, "AUTH-002");
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @Test
  void 멱등_키가_없으면_400_COMMON_001이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID company = createCompany(me, "REJECTED", "사유");

    // when
    ResultActions result = perform(me, post(registrationRequests(company)));

    // then
    expectProblem(result, 400, "COMMON-001");
    assertThat(company(company)).containsEntry("status", "REJECTED");
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  @Test
  void 편지_저장이_실패하면_기업과_멱등_기록도_롤백되고_다시_보내면_202다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID company = createCompany(me, "REJECTED", "사유");

    // when
    ResultActions failed = failingOutboxInserts(() -> reapply(me, company, "key-1"));
    ResultActions retried = reapply(me, company, "key-1");

    // then
    expectProblem(failed, 500, "COMMON-999");
    retried.andExpect(status().isAccepted());
    assertThat(company(company)).containsEntry("status", "PENDING");
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
    assertThat(count("issuer.idempotency_records")).isEqualTo(1);
  }

  @Test
  void 시계가_멈춰도_반려와_재신청의_변경_시각이_늘어나_옛_반려_결정을_다시_받아도_무시한다() throws Exception {
    // given
    TestClock.INSTANCE.pin(OLD);
    long me = createUser("ceo01", "ACTIVE");
    UUID company = createCompany(me, "PENDING", null);
    receiveDecision(UUID.randomUUID(), company, OLD).andExpect(status().isOk());
    Instant rejectedAt = changedAt(company);
    ResultActions reapplied = reapply(me, company, "key-1").andExpect(status().isAccepted());

    // when
    ResultActions replayed = receiveDecision(UUID.randomUUID(), company, OLD);

    // then
    assertThat(rejectedAt).isEqualTo(OLD.plus(1, ChronoUnit.MICROS));
    assertThat(Instant.parse(JsonPath.read(body(reapplied), "$.updatedAt")))
        .isEqualTo(OLD.plus(2, ChronoUnit.MICROS));
    replayed.andExpect(status().isOk());
    assertThat(body(replayed)).contains("\"outcome\":\"IGNORED\"");
    assertThat(company(company))
        .containsEntry("status", "PENDING")
        .containsEntry("review_reason", null);
  }

  @Test
  void 나노초_시계에서도_보낸_requestedAt이_DB_변경_시각과_같아_새_결정은_반영되고_옛_결정은_무시된다() throws Exception {
    // given
    TestClock.INSTANCE.pin(Instant.parse("2026-12-01T00:00:00.123456789Z"));
    long me = createUser("ceo01", "ACTIVE");
    String registered =
        body(
            perform(
                    me,
                    post("/api/v1/companies")
                        .header("Idempotency-Key", "key-register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                            "{\"businessNumber\":\"1234567890\",\"name\":\"원코인\",\"representativeName\":\"홍길동\",\"managerName\":\"김담당\",\"managerPhone\":\"010-1234-5678\"}"))
                .andExpect(status().isCreated()));
    UUID company = UUID.fromString(JsonPath.read(registered, "$.companyId"));
    Instant firstRequestedAt = requestedAt(0);
    Instant firstChangedAt = changedAt(company);
    receiveDecision(UUID.randomUUID(), company, "REJECTED", firstRequestedAt)
        .andExpect(status().isOk());
    reapply(me, company, "key-reapply").andExpect(status().isAccepted());
    Instant secondRequestedAt = requestedAt(1);
    Instant secondChangedAt = changedAt(company);

    // when
    ResultActions old = receiveDecision(UUID.randomUUID(), company, "REJECTED", firstRequestedAt);
    ResultActions current =
        receiveDecision(UUID.randomUUID(), company, "APPROVED", secondRequestedAt);

    // then
    assertThat(firstRequestedAt)
        .isEqualTo(Instant.parse("2026-12-01T00:00:00.123456Z"))
        .isEqualTo(firstChangedAt);
    assertThat(secondRequestedAt).isEqualTo(secondChangedAt).isAfter(firstRequestedAt);
    assertThat(body(old)).contains("\"outcome\":\"IGNORED\"");
    assertThat(body(current)).contains("\"outcome\":\"APPLIED\"");
    assertThat(company(company)).containsEntry("status", "APPROVED");
  }

  // 저장 순서(delivery_order)로 index번째 기업 등록 요청 편지의 requestedAt을 읽는다.
  private static Instant requestedAt(int index) {
    return Instant.parse(
        ADMIN_JDBC
            .queryForList(
                "SELECT payload->>'requestedAt' FROM issuer.integration_outboxes"
                    + " WHERE event_type = 'COMPANY_REGISTRATION_REQUESTED' ORDER BY delivery_order",
                String.class)
            .get(index));
  }

  @Test
  void 같은_기업의_두_멤버가_다른_키로_동시에_재신청하면_하나만_202이고_편지는_한_통이다() throws Exception {
    // given
    long first = createUser("ceo01", "ACTIVE");
    long second = createUser("ceo02", "ACTIVE");
    UUID company = createCompany(first, "REJECTED", "사유");
    ADMIN_JDBC.update(
        "INSERT INTO issuer.company_members (company_id, user_id, role) VALUES (?, ?, 'OWNER')",
        company,
        second);
    CountDownLatch start = new CountDownLatch(1);
    ExecutorService executor = Executors.newFixedThreadPool(2);

    // when
    List<Integer> statuses = new ArrayList<>();
    try {
      List<Future<ResultActions>> runs =
          List.of(
              executor.submit(() -> {
                start.await(5, TimeUnit.SECONDS);
                return reapply(first, company, "key-a");
              }),
              executor.submit(() -> {
                start.await(5, TimeUnit.SECONDS);
                return reapply(second, company, "key-b");
              }));
      start.countDown();
      for (Future<ResultActions> run : runs) {
        statuses.add(run.get(10, TimeUnit.SECONDS).andReturn().getResponse().getStatus());
      }
    } finally {
      executor.shutdownNow();
    }

    // then
    assertThat(statuses).containsExactlyInAnyOrder(202, 422);
    assertThat(company(company)).containsEntry("status", "PENDING");
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
    assertThat(count("issuer.idempotency_records")).isEqualTo(1);
  }

  private ResultActions receiveDecision(UUID eventId, UUID company, Instant requestedAt)
      throws Exception {
    return receiveDecision(eventId, company, "REJECTED", requestedAt);
  }

  private ResultActions receiveDecision(
      UUID eventId, UUID company, String decision, Instant requestedAt) throws Exception {
    String event =
        "{\"eventId\":\""
            + eventId
            + "\",\"eventType\":\"COMPANY_REGISTRATION_DECIDED\",\"aggregateId\":\""
            + company
            + "\",\"occurredAt\":\"2026-12-01T00:00:00Z\",\"payload\":{\"companyId\":\""
            + company
            + "\",\"decision\":\""
            + decision
            + "\",\"reason\":\"재무제표 누락\","
            + "\"decidedAt\":\"2026-12-01T00:00:00Z\",\"requestedAt\":\""
            + requestedAt
            + "\"}}";
    return mockMvc.perform(
        post("/api/v1/internal/broker/events")
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + BROKER_EVENT_TOKEN)
            .contentType(MediaType.APPLICATION_JSON)
            .content(event));
  }

  private static Instant changedAt(UUID company) {
    return ((Timestamp) company(company).get("status_changed_at")).toInstant();
  }

  @Test
  void 반려된_기업의_승인_상태를_조회하면_상태와_사유와_변경_시각을_돌려준다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID company = createCompany(me, "REJECTED", "재무제표 누락");

    // when
    ResultActions result = perform(me, get(registration(company)));

    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"companyId\":\""
                        + company
                        + "\",\"status\":\"REJECTED\",\"reason\":\"재무제표 누락\","
                        + "\"updatedAt\":\"2026-12-01T00:00:00.123456Z\"}",
                    JsonCompareMode.STRICT));
  }

  @Test
  void 승인_대기_기업은_사유가_null이다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    UUID company = createCompany(me, "PENDING", null);

    // when
    ResultActions result = perform(me, get(registration(company)));

    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"companyId\":\""
                        + company
                        + "\",\"status\":\"PENDING\",\"reason\":null,"
                        + "\"updatedAt\":\"2026-12-01T00:00:00.123456Z\"}",
                    JsonCompareMode.STRICT));
  }

  @Test
  void 남의_기업과_없는_기업의_승인_상태_조회는_instance만_다른_같은_404다() throws Exception {
    // given
    long me = createUser("ceo01", "ACTIVE");
    long other = createUser("ceo02", "ACTIVE");
    UUID foreign = createCompany(other, "REJECTED", "사유");
    UUID missing = UUID.randomUUID();

    // when
    ResultActions foreignResult = perform(me, get(registration(foreign)));
    ResultActions missingResult = perform(me, get(registration(missing)));

    // then
    expectProblem(foreignResult, 404, "COMMON-004");
    expectProblem(missingResult, 404, "COMMON-004");
    Map<String, Object> foreignBody = JsonPath.read(body(foreignResult), "$");
    Map<String, Object> missingBody = JsonPath.read(body(missingResult), "$");
    foreignBody.remove("instance");
    missingBody.remove("instance");
    assertThat(missingBody).isEqualTo(foreignBody);
  }

  @Test
  void 비활성_사용자의_승인_상태_조회는_403_AUTH_002다() throws Exception {
    // given
    long me = createUser("ceo01", "INACTIVE");
    UUID company = createCompany(me, "PENDING", null);

    // when
    ResultActions result = perform(me, get(registration(company)));

    // then
    expectProblem(result, 403, "AUTH-002");
  }

  @Test
  void 토큰_없이_승인_상태를_조회하면_401_AUTH_003이다() throws Exception {
    // given
    UUID company = UUID.randomUUID();

    // when
    ResultActions result = mockMvc.perform(get(registration(company)));

    // then
    expectProblem(result, 401, "AUTH-003");
  }

  private ResultActions reapply(long userId, UUID company, String key) throws Exception {
    return perform(userId, post(registrationRequests(company)).header("Idempotency-Key", key));
  }

  private ResultActions perform(long userId, MockHttpServletRequestBuilder request)
      throws Exception {
    return mockMvc.perform(
        request.header(
            HttpHeaders.AUTHORIZATION, "Bearer " + jwtTokenProvider.issue(userId, "USER").value()));
  }

  private static String registrationRequests(UUID company) {
    return "/api/v1/companies/" + company + "/registration-requests";
  }

  private static String registration(UUID company) {
    return "/api/v1/companies/" + company + "/registration";
  }

  private static long createUser(String loginId, String status) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.users (login_id, role, status) VALUES (?, 'USER', ?) RETURNING id",
        Long.class,
        loginId,
        status);
  }

  private static UUID createCompany(long ownerId, String status, String reason) {
    UUID company =
        ADMIN_JDBC.queryForObject(
            "INSERT INTO issuer.companies"
                + " (business_number, name, status, review_reason, status_changed_at)"
                + " VALUES (lpad((floor(random() * 1e10))::bigint::text, 10, '0'), '원코인', ?, ?, ?)"
                + " RETURNING id",
            UUID.class,
            status,
            reason,
            Timestamp.from(OLD));
    ADMIN_JDBC.update(
        "INSERT INTO issuer.company_members (company_id, user_id, role) VALUES (?, ?, 'OWNER')",
        company,
        ownerId);
    return company;
  }

  private static Map<String, Object> company(UUID id) {
    return ADMIN_JDBC.queryForMap(
        "SELECT status, review_reason, status_changed_at FROM issuer.companies WHERE id = ?", id);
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
