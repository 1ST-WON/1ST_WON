package com.woncoin.issuer.company;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.willAnswer;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.mockingDetails;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.issuer.auth.repository.UserRepository;
import com.woncoin.issuer.company.entity.CompanyMember;
import com.woncoin.issuer.company.repository.CompanyMemberRepository;
import com.woncoin.issuer.company.repository.CompanyRepository;
import com.woncoin.issuer.global.support.IntegrationTestSupport;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.mockito.stubbing.Answer;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

class CompanyRegistrationIntegrationTest extends IntegrationTestSupport {

  private static final String URL = "/api/v1/companies";

  @Autowired private MockMvc mockMvc;
  @Autowired private JdbcTemplate issuerJdbc;
  @Autowired private JwtTokenProvider jwtTokenProvider;

  @MockitoSpyBean private UserRepository userRepository;
  @MockitoSpyBean private CompanyRepository companyRepository;
  @MockitoSpyBean private CompanyMemberRepository companyMemberRepository;

  @Test
  void 등록하면_201이고_기업_PENDING_소속_OWNER_멱등_기록이_저장된다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");

    // when
    ResultActions result = register(userId, "key-1", body("1234567890", "원코인"));

    // then
    result.andExpect(status().isCreated());
    String companyId = companyId(result);
    assertThat(JsonPath.<String>read(content(result), "$.status")).isEqualTo("PENDING");
    Map<String, Object> company =
        issuerJdbc.queryForMap(
            "SELECT business_number, name, status FROM issuer.companies WHERE id = ?::uuid",
            companyId);
    assertThat(company)
        .containsEntry("business_number", "1234567890")
        .containsEntry("name", "원코인")
        .containsEntry("status", "PENDING");
    assertThat(
            issuerJdbc.queryForObject(
                "SELECT role FROM issuer.company_members WHERE company_id = ?::uuid AND user_id = ?",
                String.class,
                companyId,
                userId))
        .isEqualTo("OWNER");
    Map<String, Object> record =
        issuerJdbc.queryForMap(
            "SELECT actor_id, route, response_code, response_body::text AS body"
                + " FROM issuer.idempotency_records WHERE key = 'key-1'");
    assertThat(record)
        .containsEntry("actor_id", String.valueOf(userId))
        .containsEntry("route", URL)
        .containsEntry("response_code", 201);
    assertThat(JsonPath.<String>read((String) record.get("body"), "$.companyId"))
        .isEqualTo(companyId);
  }

  @Test
  void 이미_있는_사업자등록번호면_409_COMPANY_001이고_DB가_늘지_않는다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    register(userId, "key-1", body("1234567890", "원코인")).andExpect(status().isCreated());

    // when
    ResultActions result = register(userId, "key-2", body("1234567890", "다른회사"));

    // then
    expectProblem(result, 409, "COMPANY-001");
    assertCounts(1, 1, 1);
  }

  @Test
  void 다른_사용자가_같은_사업자등록번호로_동시에_등록하면_하나만_201이고_나머지는_409_COMPANY_001이다() throws Exception {
    // given
    long first = createUser("ceo01", "ACTIVE");
    long second = createUser("ceo02", "ACTIVE");
    CyclicBarrier precheck = new CyclicBarrier(2);
    Answer<?> real = realAnswer(companyRepository);
    willAnswer(
            invocation -> {
              Object exists = real.answer(invocation);
              precheck.await(10, TimeUnit.SECONDS);
              return exists;
            })
        .given(companyRepository)
        .existsByBusinessNumber("1234567890");

    // when
    List<ResultActions> results =
        concurrently(
            () -> register(first, "key-1", body("1234567890", "원코인")),
            () -> register(second, "key-1", body("1234567890", "원코인")));

    // then
    assertStatuses(results, 201, 409);
    expectProblem(failed(results), 409, "COMPANY-001");
    assertCounts(1, 1, 1);
  }

  @Test
  void 비활성_사용자면_403_AUTH_002이고_기록이_남지_않는다() throws Exception {
    // given
    long userId = createUser("ceo01", "INACTIVE");

    // when
    ResultActions result = register(userId, "key-1", body("1234567890", "원코인"));

    // then
    expectProblem(result, 403, "AUTH-002");
    assertCounts(0, 0, 0);
  }

  @Test
  void 토큰의_사용자가_DB에_없으면_401_AUTH_004다() throws Exception {
    // given
    long missingUserId = 999L;

    // when
    ResultActions result = register(missingUserId, "key-1", body("1234567890", "원코인"));

    // then
    expectProblem(result, 401, "AUTH-004");
    assertCounts(0, 0, 0);
  }

  @Test
  void 같은_키_같은_본문을_다시_보내면_같은_companyId로_201이고_기업은_하나다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    String firstId =
        companyId(
            register(userId, "key-1", body("1234567890", "원코인")).andExpect(status().isCreated()));

    // when
    ResultActions retry = register(userId, "key-1", body("1234567890", "원코인"));

    // then
    retry.andExpect(status().isCreated());
    assertThat(companyId(retry)).isEqualTo(firstId);
    assertCounts(1, 1, 1);
  }

  @Test
  void 같은_키에_다른_본문이면_409_COMMON_006이고_DB가_바뀌지_않는다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    register(userId, "key-1", body("1234567890", "원코인")).andExpect(status().isCreated());

    // when
    ResultActions result = register(userId, "key-1", body("1234567891", "원코인"));

    // then
    expectProblem(result, 409, "COMMON-006");
    assertCounts(1, 1, 1);
  }

  @ParameterizedTest
  @MethodSource("invalidKeys")
  void 멱등_키가_없거나_비었거나_255자를_넘으면_400_COMMON_001이고_기록이_없다(String key) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");

    // when
    ResultActions result = register(userId, key, body("1234567890", "원코인"));

    // then
    expectProblem(result, 400, "COMMON-001");
    assertCounts(0, 0, 0);
  }

  static Stream<String> invalidKeys() {
    return Stream.of(null, "", "   ", "k".repeat(256));
  }

  @ParameterizedTest
  @MethodSource("nulBodies")
  void 문자열에_NUL_문자가_있으면_400_COMMON_001이고_DB가_바뀌지_않는다(String body) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");

    // when
    ResultActions result = register(userId, "key-1", body);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertCounts(0, 0, 0);
  }

  static Stream<String> nulBodies() {
    return Stream.of(body("1234567890", "원\\u0000코인"), body("123456789\\u0000", "원코인"));
  }

  @Test
  void 같은_키_같은_본문이_동시에_오면_둘_다_201이고_같은_companyId다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    CyclicBarrier beforeLock = new CyclicBarrier(2);
    Answer<?> real = realAnswer(userRepository);
    willAnswer(
            invocation -> {
              beforeLock.await(10, TimeUnit.SECONDS);
              return real.answer(invocation);
            })
        .given(userRepository)
        .findByIdForUpdate(userId);
    Callable<ResultActions> request = () -> register(userId, "key-1", body("1234567890", "원코인"));

    // when
    List<ResultActions> results = concurrently(request, request);

    // then
    assertStatuses(results, 201, 201);
    assertThat(companyId(results.get(0))).isEqualTo(companyId(results.get(1)));
    assertCounts(1, 1, 1);
  }

  @Test
  void 다른_사용자가_같은_키를_쓰면_별개_요청으로_처리된다() throws Exception {
    // given
    long first = createUser("ceo01", "ACTIVE");
    long second = createUser("ceo02", "ACTIVE");
    String firstId =
        companyId(
            register(first, "key-1", body("1234567890", "원코인")).andExpect(status().isCreated()));

    // when
    ResultActions result = register(second, "key-1", body("1234567891", "투코인"));

    // then
    result.andExpect(status().isCreated());
    assertThat(companyId(result)).isNotEqualTo(firstId);
    assertCounts(2, 2, 2);
  }

  @Test
  void 소속_저장이_실패하면_기업과_멱등_기록도_롤백되고_같은_키로_다시_보내면_201이다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    willThrow(new IllegalStateException("member insert failed"))
        .willAnswer(realAnswer(companyMemberRepository))
        .given(companyMemberRepository)
        .saveAndFlush(any(CompanyMember.class));

    // when
    ResultActions failed = register(userId, "key-1", body("1234567890", "원코인"));

    // then
    expectProblem(failed, 500, "COMMON-999");
    assertCounts(0, 0, 0);
    register(userId, "key-1", body("1234567890", "원코인")).andExpect(status().isCreated());
    assertCounts(1, 1, 1);
  }

  @Test
  void 기업이_2개면_3번째는_201이고_3개면_4번째는_409_COMPANY_002다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    register(userId, "key-1", body("1000000001", "원코인1")).andExpect(status().isCreated());
    register(userId, "key-2", body("1000000002", "원코인2")).andExpect(status().isCreated());

    // when
    ResultActions third = register(userId, "key-3", body("1000000003", "원코인3"));
    ResultActions fourth = register(userId, "key-4", body("1000000004", "원코인4"));

    // then
    third.andExpect(status().isCreated());
    expectProblem(fourth, 409, "COMPANY-002");
    assertCounts(3, 3, 3);
  }

  @Test
  void 기업이_2개인_사용자의_두_번째_동시_등록은_첫_등록의_잠금을_기다린_뒤_409_COMPANY_002다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    register(userId, "key-1", body("1000000001", "원코인1")).andExpect(status().isCreated());
    register(userId, "key-2", body("1000000002", "원코인2")).andExpect(status().isCreated());
    CountDownLatch held = new CountDownLatch(1);
    CountDownLatch release = new CountDownLatch(1);
    AtomicBoolean firstCall = new AtomicBoolean(true);
    Answer<?> real = realAnswer(companyMemberRepository);
    willAnswer(
            invocation -> {
              Object count = real.answer(invocation);
              if (firstCall.getAndSet(false)) {
                held.countDown();
                release.await(10, TimeUnit.SECONDS);
              }
              return count;
            })
        .given(companyMemberRepository)
        .countByIdUserId(userId);

    // when
    HeldRun run =
        runSecondWhileFirstHeld(
            () -> register(userId, "key-3", body("1000000003", "원코인3")),
            () -> register(userId, "key-4", body("1000000004", "원코인4")),
            held,
            release);

    // then
    assertThat(run.secondWaited()).isTrue();
    assertStatuses(run.results(), 201, 409);
    expectProblem(failed(run.results()), 409, "COMPANY-002");
    assertThat(memberCount(userId)).isEqualTo(3);
    assertCounts(3, 3, 3);
  }

  @Test
  void 등록이_사용자_잠금을_기다리는_동안_다른_트랜잭션이_비활성화하면_그_커밋_뒤_상태로_403_AUTH_002다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    ExecutorService executor = Executors.newSingleThreadExecutor();
    Future<ResultActions> request;
    boolean waited;
    try (Connection admin = ADMIN_JDBC.getDataSource().getConnection()) {
      admin.setAutoCommit(false);
      try (PreparedStatement deactivate =
          admin.prepareStatement("UPDATE issuer.users SET status = 'INACTIVE' WHERE id = ?")) {
        deactivate.setLong(1, userId);
        deactivate.executeUpdate();
      }

      // when
      request = executor.submit(() -> register(userId, "key-1", body("1234567890", "원코인")));
      waited = awaitLockWaiters(1);
      admin.commit();
    }
    ResultActions result;
    try {
      result = request.get(30, TimeUnit.SECONDS);
    } finally {
      executor.shutdownNow();
    }

    // then
    assertThat(waited).isTrue();
    expectProblem(result, 403, "AUTH-002");
    assertCounts(0, 0, 0);
  }

  @Test
  void 등록하면_기업_등록_요청_편지_한_통이_PENDING으로_함께_저장된다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");

    // when
    ResultActions result = register(userId, "key-1", body("1234567890", "원코인"));

    // then
    result.andExpect(status().isCreated());
    String companyId = companyId(result);
    Map<String, Object> outbox =
        issuerJdbc.queryForMap(
            "SELECT event_type, aggregate_id, status, attempt_count, payload::text AS payload"
                + " FROM issuer.integration_outboxes");
    assertThat(outbox)
        .containsEntry("event_type", "COMPANY_REGISTRATION_REQUESTED")
        .containsEntry("aggregate_id", companyId)
        .containsEntry("status", "PENDING")
        .containsEntry("attempt_count", 0);
    Map<String, Object> payload = JsonPath.read((String) outbox.get("payload"), "$");
    assertThat(payload)
        .containsOnlyKeys("companyId", "name", "businessNumber", "requestedAt")
        .containsEntry("companyId", companyId)
        .containsEntry("name", "원코인")
        .containsEntry("businessNumber", "1234567890");
    Timestamp changedAt =
        issuerJdbc.queryForObject(
            "SELECT status_changed_at FROM issuer.companies WHERE id = ?::uuid",
            Timestamp.class,
            companyId);
    assertThat(Instant.parse((String) payload.get("requestedAt"))).isEqualTo(changedAt.toInstant());
  }

  @Test
  void 같은_키로_다시_보내거나_중복_사업자등록번호로_거절되어도_편지는_한_통이다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    register(userId, "key-1", body("1234567890", "원코인")).andExpect(status().isCreated());

    // when
    ResultActions retry = register(userId, "key-1", body("1234567890", "원코인"));
    ResultActions duplicate = register(userId, "key-2", body("1234567890", "다른회사"));

    // then
    retry.andExpect(status().isCreated());
    expectProblem(duplicate, 409, "COMPANY-001");
    assertThat(count("issuer.integration_outboxes")).isEqualTo(1);
  }

  @Test
  void 소속_저장이_실패하면_편지도_롤백된다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    willThrow(new IllegalStateException("member insert failed"))
        .willAnswer(realAnswer(companyMemberRepository))
        .given(companyMemberRepository)
        .saveAndFlush(any(CompanyMember.class));

    // when
    ResultActions failed = register(userId, "key-1", body("1234567890", "원코인"));

    // then
    expectProblem(failed, 500, "COMMON-999");
    assertThat(count("issuer.integration_outboxes")).isZero();
  }

  private long createUser(String loginId, String status) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.users (login_id, role, status) VALUES (?, 'USER', ?) RETURNING id",
        Long.class,
        loginId,
        status);
  }

  private ResultActions register(long userId, String key, String body) throws Exception {
    MockHttpServletRequestBuilder request =
        post(URL)
            .header(
                HttpHeaders.AUTHORIZATION,
                "Bearer " + jwtTokenProvider.issue(userId, "USER").value())
            .contentType(MediaType.APPLICATION_JSON)
            .content(body);
    if (key != null) {
      request.header("Idempotency-Key", key);
    }
    return mockMvc.perform(request);
  }

  private static List<ResultActions> concurrently(
      Callable<ResultActions> first, Callable<ResultActions> second) throws Exception {
    ExecutorService executor = Executors.newFixedThreadPool(2);
    Future<ResultActions> a = executor.submit(first);
    Future<ResultActions> b = executor.submit(second);
    try {
      return List.of(a.get(30, TimeUnit.SECONDS), b.get(30, TimeUnit.SECONDS));
    } finally {
      a.cancel(true);
      b.cancel(true);
      executor.shutdownNow();
      assertThat(executor.awaitTermination(10, TimeUnit.SECONDS)).isTrue();
    }
  }

  private static HeldRun runSecondWhileFirstHeld(
      Callable<ResultActions> first,
      Callable<ResultActions> second,
      CountDownLatch held,
      CountDownLatch release)
      throws Exception {
    ExecutorService executor = Executors.newFixedThreadPool(2);
    try {
      Future<ResultActions> a = executor.submit(first);
      assertThat(held.await(10, TimeUnit.SECONDS)).isTrue();
      Future<ResultActions> b = executor.submit(second);
      boolean waited = awaitLockWaiters(1);
      release.countDown();
      return new HeldRun(List.of(a.get(30, TimeUnit.SECONDS), b.get(30, TimeUnit.SECONDS)), waited);
    } finally {
      release.countDown();
      executor.shutdownNow();
      assertThat(executor.awaitTermination(10, TimeUnit.SECONDS)).isTrue();
    }
  }

  private record HeldRun(List<ResultActions> results, boolean secondWaited) {}

  private static Answer<?> realAnswer(Object spy) {
    return mockingDetails(spy).getMockCreationSettings().getDefaultAnswer();
  }

  private static void assertStatuses(List<ResultActions> results, Integer... expected) {
    assertThat(results)
        .extracting(result -> result.andReturn().getResponse().getStatus())
        .containsExactlyInAnyOrder(expected);
  }

  private static ResultActions failed(List<ResultActions> results) {
    return results.stream()
        .filter(result -> result.andReturn().getResponse().getStatus() != 201)
        .findFirst()
        .orElseThrow();
  }

  private void assertCounts(int companies, int members, int records) {
    assertThat(count("issuer.companies")).isEqualTo(companies);
    assertThat(count("issuer.company_members")).isEqualTo(members);
    assertThat(count("issuer.idempotency_records")).isEqualTo(records);
  }

  private int count(String table) {
    return ADMIN_JDBC.queryForObject("SELECT count(*) FROM " + table, Integer.class);
  }

  private int memberCount(long userId) {
    return ADMIN_JDBC.queryForObject(
        "SELECT count(*) FROM issuer.company_members WHERE user_id = ?", Integer.class, userId);
  }

  private static String body(String businessNumber, String name) {
    return "{\"businessNumber\":\""
        + businessNumber
        + "\",\"name\":\""
        + name
        + "\",\"representativeName\":\"홍길동\",\"managerName\":\"김담당\",\"managerPhone\":\"010-1234-5678\"}";
  }

  private static String companyId(ResultActions result) throws Exception {
    return JsonPath.read(content(result), "$.companyId");
  }

  private static String content(ResultActions result) throws Exception {
    return result.andReturn().getResponse().getContentAsString();
  }
}
