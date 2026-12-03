package com.woncoin.issuer.project;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.willAnswer;
import static org.mockito.Mockito.mockingDetails;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.issuer.auth.repository.UserRepository;
import com.woncoin.issuer.global.support.IntegrationTestSupport;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.stubbing.Answer;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

class ProjectRegistrationIntegrationTest extends IntegrationTestSupport {

  private static final String URL = "/api/v1/projects";

  @Autowired private MockMvc mockMvc;
  @Autowired private JwtTokenProvider jwtTokenProvider;

  @MockitoSpyBean private UserRepository userRepository;

  @Test
  void 승인된_기업의_멤버가_등록하면_201이고_DRAFT_사업과_멱등_기록이_저장된다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);

    // when
    ResultActions result = register(userId, "key-1", body(companyId, "9999999999999999999"));

    // then
    result.andExpect(status().isCreated());
    String projectId = projectId(result);
    assertThat(JsonPath.<String>read(content(result), "$.status")).isEqualTo("DRAFT");
    Map<String, Object> project =
        ADMIN_JDBC.queryForMap(
            "SELECT company_id, name, summary, funding_purpose, business_cost, status"
                + " FROM issuer.projects WHERE id = ?::uuid",
            projectId);
    assertThat(project)
        .containsEntry("company_id", companyId)
        .containsEntry("name", "WattON Biz")
        .containsEntry("summary", "소상공인 전력관리기기")
        .containsEntry("funding_purpose", "외주 생산")
        .containsEntry("business_cost", new BigDecimal("9999999999999999999"))
        .containsEntry("status", "DRAFT");
    Map<String, Object> record =
        ADMIN_JDBC.queryForMap(
            "SELECT actor_id, route, response_code, response_body::text AS body"
                + " FROM issuer.idempotency_records WHERE key = 'key-1'");
    assertThat(record)
        .containsEntry("actor_id", String.valueOf(userId))
        .containsEntry("route", URL)
        .containsEntry("response_code", 201);
    assertThat(JsonPath.<String>read((String) record.get("body"), "$.projectId"))
        .isEqualTo(projectId);
  }

  @Test
  void 멤버가_아닌_기업이면_404_COMMON_004이고_기록이_남지_않는다() throws Exception {
    // given
    long owner = createUser("ceo01", "ACTIVE");
    long stranger = createUser("ceo02", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", owner);

    // when
    ResultActions result = register(stranger, "key-1", body(companyId, "1000"));

    // then
    expectProblem(result, 404, "COMMON-004");
    assertCounts(0, 0);
  }

  @Test
  void 없는_기업이면_멤버가_아닐_때와_같은_404_본문이다() throws Exception {
    // given
    long owner = createUser("ceo01", "ACTIVE");
    long stranger = createUser("ceo02", "ACTIVE");
    UUID otherCompany = createCompany("1234567890", "APPROVED", owner);
    String notMember = content(register(stranger, "key-1", body(otherCompany, "1000")));

    // when
    ResultActions result = register(stranger, "key-2", body(UUID.randomUUID(), "1000"));

    // then
    expectProblem(result, 404, "COMMON-004");
    assertThat(withoutInstance(content(result))).isEqualTo(withoutInstance(notMember));
    assertCounts(0, 0);
  }

  @ParameterizedTest
  @ValueSource(strings = {"PENDING", "REJECTED"})
  void 승인되지_않은_기업이면_422_COMMON_007이고_기록이_남지_않는다(String companyStatus) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", companyStatus, userId);

    // when
    ResultActions result = register(userId, "key-1", body(companyId, "1000"));

    // then
    expectProblem(result, 422, "COMMON-007");
    assertCounts(0, 0);
  }

  @Test
  void 비활성_사용자면_403_AUTH_002이고_기록이_남지_않는다() throws Exception {
    // given
    long userId = createUser("ceo01", "INACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);

    // when
    ResultActions result = register(userId, "key-1", body(companyId, "1000"));

    // then
    expectProblem(result, 403, "AUTH-002");
    assertCounts(0, 0);
  }

  @Test
  void 토큰의_사용자가_DB에_없으면_401_AUTH_004다() throws Exception {
    // given
    long missingUserId = 999L;

    // when
    ResultActions result = register(missingUserId, "key-1", body(UUID.randomUUID(), "1000"));

    // then
    expectProblem(result, 401, "AUTH-004");
    assertCounts(0, 0);
  }

  @Test
  void 같은_키_같은_본문을_다시_보내면_같은_projectId로_201이고_사업은_하나다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);
    String firstId =
        projectId(
            register(userId, "key-1", body(companyId, "1000")).andExpect(status().isCreated()));

    // when
    ResultActions retry = register(userId, "key-1", body(companyId, "1000"));

    // then
    retry.andExpect(status().isCreated());
    assertThat(projectId(retry)).isEqualTo(firstId);
    assertCounts(1, 1);
  }

  @Test
  void 같은_키에_다른_본문이면_409_COMMON_006이고_DB가_바뀌지_않는다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);
    register(userId, "key-1", body(companyId, "1000")).andExpect(status().isCreated());

    // when
    ResultActions result = register(userId, "key-1", body(companyId, "2000"));

    // then
    expectProblem(result, 409, "COMMON-006");
    assertCounts(1, 1);
    assertThat(
            ADMIN_JDBC.queryForObject(
                "SELECT business_cost FROM issuer.projects", BigDecimal.class))
        .isEqualByComparingTo("1000");
  }

  @ParameterizedTest
  @MethodSource("invalidKeys")
  void 멱등_키가_없거나_비었거나_255자를_넘으면_400_COMMON_001이고_기록이_없다(String key) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);

    // when
    ResultActions result = register(userId, key, body(companyId, "1000"));

    // then
    expectProblem(result, 400, "COMMON-001");
    assertCounts(0, 0);
  }

  static Stream<String> invalidKeys() {
    return Stream.of(null, "", "   ", "k".repeat(256));
  }

  @Test
  void 같은_키_같은_본문이_동시에_오면_둘_다_201이고_같은_projectId다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);
    CyclicBarrier beforeLock = new CyclicBarrier(2);
    Answer<?> real = mockingDetails(userRepository).getMockCreationSettings().getDefaultAnswer();
    willAnswer(
            invocation -> {
              beforeLock.await(10, TimeUnit.SECONDS);
              return real.answer(invocation);
            })
        .given(userRepository)
        .findByIdForUpdate(userId);
    Callable<ResultActions> request = () -> register(userId, "key-1", body(companyId, "1000"));

    // when
    List<ResultActions> results = concurrently(request, request);

    // then
    assertThat(results)
        .extracting(result -> result.andReturn().getResponse().getStatus())
        .containsExactly(201, 201);
    assertThat(projectId(results.get(0))).isEqualTo(projectId(results.get(1)));
    assertCounts(1, 1);
  }

  @Test
  void 다른_사용자가_같은_키를_쓰면_별개_요청으로_처리된다() throws Exception {
    // given
    long first = createUser("ceo01", "ACTIVE");
    long second = createUser("ceo02", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", first);
    addMember(companyId, second);
    String firstId =
        projectId(
            register(first, "key-1", body(companyId, "1000")).andExpect(status().isCreated()));

    // when
    ResultActions result = register(second, "key-1", body(companyId, "1000"));

    // then
    result.andExpect(status().isCreated());
    assertThat(projectId(result)).isNotEqualTo(firstId);
    assertCounts(2, 2);
  }

  @Test
  void 등록이_기업_잠금을_기다리는_동안_다른_트랜잭션이_반려하면_그_커밋_뒤_상태로_422_COMMON_007이다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);
    ExecutorService executor = Executors.newSingleThreadExecutor();
    Future<ResultActions> request;
    boolean waited;
    try (Connection admin = ADMIN_JDBC.getDataSource().getConnection()) {
      admin.setAutoCommit(false);
      try (PreparedStatement reject =
          admin.prepareStatement("UPDATE issuer.companies SET status = 'REJECTED' WHERE id = ?")) {
        reject.setObject(1, companyId);
        reject.executeUpdate();
      }

      // when
      request = executor.submit(() -> register(userId, "key-1", body(companyId, "1000")));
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
    expectProblem(result, 422, "COMMON-007");
    assertCounts(0, 0);
  }

  private long createUser(String loginId, String status) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.users (login_id, role, status) VALUES (?, 'USER', ?) RETURNING id",
        Long.class,
        loginId,
        status);
  }

  private UUID createCompany(String businessNumber, String status, long ownerId) {
    UUID companyId =
        ADMIN_JDBC.queryForObject(
            "INSERT INTO issuer.companies (business_number, name, status) VALUES (?, '원코인', ?)"
                + " RETURNING id",
            UUID.class,
            businessNumber,
            status);
    ADMIN_JDBC.update(
        "INSERT INTO issuer.company_members (company_id, user_id, role) VALUES (?, ?, 'OWNER')",
        companyId,
        ownerId);
    return companyId;
  }

  private void addMember(UUID companyId, long userId) {
    ADMIN_JDBC.update(
        "INSERT INTO issuer.company_members (company_id, user_id, role) VALUES (?, ?, 'OWNER')",
        companyId,
        userId);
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

  private void assertCounts(int projects, int records) {
    assertThat(count("issuer.projects")).isEqualTo(projects);
    assertThat(count("issuer.idempotency_records")).isEqualTo(records);
  }

  private int count(String table) {
    return ADMIN_JDBC.queryForObject("SELECT count(*) FROM " + table, Integer.class);
  }

  private static String body(UUID companyId, String businessCost) {
    return "{\"companyId\":\""
        + companyId
        + "\",\"name\":\"WattON Biz\",\"summary\":\"소상공인 전력관리기기\""
        + ",\"fundingPurpose\":\"외주 생산\",\"businessCost\":\""
        + businessCost
        + "\"}";
  }

  private static String withoutInstance(String problem) {
    return problem.replaceAll("\"instance\":\"[^\"]*\",?", "");
  }

  private static String projectId(ResultActions result) throws Exception {
    return JsonPath.read(content(result), "$.projectId");
  }

  private static String content(ResultActions result) throws Exception {
    return result.andReturn().getResponse().getContentAsString();
  }
}
