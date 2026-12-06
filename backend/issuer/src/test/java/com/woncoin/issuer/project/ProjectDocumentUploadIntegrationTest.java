package com.woncoin.issuer.project;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.BDDMockito.then;
import static org.mockito.BDDMockito.willAnswer;
import static org.mockito.Mockito.mockingDetails;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.issuer.global.storage.ObjectStorage;
import com.woncoin.issuer.global.storage.TestDocuments;
import com.woncoin.issuer.global.support.StorageIntegrationTestSupport;
import com.woncoin.issuer.project.repository.ProjectRepository;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.stubbing.Answer;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

class ProjectDocumentUploadIntegrationTest extends StorageIntegrationTestSupport {

  private static final String URL = "/api/v1/projects/{id}/documents";
  private static final String ROUTE = "/api/v1/projects/{id}/documents";
  private static final String KEY_PATTERN =
      "^project-documents/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.pdf$";

  @Autowired private MockMvc mockMvc;
  @Autowired private JwtTokenProvider jwtTokenProvider;
  @Autowired private JdbcTemplate issuerJdbc;

  @MockitoSpyBean private ObjectStorage objectStorage;
  @MockitoSpyBean private ProjectRepository projectRepository;

  @Test
  void 멤버가_DRAFT_사업에_올리면_201_version_0이고_project_documents에_저장된다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId), "DRAFT");
    byte[] content = TestDocuments.pdf(2048);

    // when
    ResultActions result = upload(userId, "key-1", projectId, "BUSINESS_PLAN", content);

    // then
    result.andExpect(status().isCreated());
    String body = content(result);
    assertThat(JsonPath.<String>read(body, "$.documentType")).isEqualTo("BUSINESS_PLAN");
    assertThat(JsonPath.<Integer>read(body, "$.version")).isZero();
    Map<String, Object> row =
        ADMIN_JDBC.queryForMap(
            "SELECT project_id, document_type, version, object_ref, checksum, uploaded_at,"
                + " uploaded_by FROM issuer.project_documents WHERE id = ?::uuid",
            JsonPath.<String>read(body, "$.documentId"));
    assertThat(row)
        .containsEntry("project_id", projectId)
        .containsEntry("document_type", "BUSINESS_PLAN")
        .containsEntry("version", 0)
        .containsEntry("checksum", TestDocuments.sha256(content))
        .containsEntry("uploaded_by", userId);
    assertThat(Instant.parse(JsonPath.read(body, "$.uploadedAt")))
        .isEqualTo(((Timestamp) row.get("uploaded_at")).toInstant());
    String objectRef = (String) row.get("object_ref");
    assertThat(objectRef).matches(KEY_PATTERN);
    assertThat(objectKeys()).containsExactly(objectRef);
    assertThat(object(objectRef)).isEqualTo(content);
    assertThat(
            ADMIN_JDBC.queryForObject("SELECT route FROM issuer.idempotency_records", String.class))
        .isEqualTo(ROUTE);
  }

  @Test
  void 보완_요청_상태에서도_올릴_수_있고_같은_종류는_version이_오른다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId), "SUPPLEMENT_REQUIRED");
    upload(userId, "key-1", projectId, "COST_ESTIMATE", TestDocuments.pdf(64, 1))
        .andExpect(status().isCreated());

    // when
    ResultActions second =
        upload(userId, "key-2", projectId, "COST_ESTIMATE", TestDocuments.pdf(64, 2));
    ResultActions otherType =
        upload(userId, "key-3", projectId, "CONTRACT", TestDocuments.pdf(64, 3));

    // then
    assertThat(JsonPath.<Integer>read(content(second), "$.version")).isEqualTo(1);
    assertThat(JsonPath.<Integer>read(content(otherType), "$.version")).isZero();
    assertCounts(3, 3, 3);
  }

  @Test
  void 반려된_사업은_재신청할_새_서류를_올릴_수_있고_사업_상태는_그대로다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId), "REJECTED");

    // when
    ResultActions result =
        upload(userId, "key-1", projectId, "BUSINESS_PLAN", TestDocuments.pdf(64));

    // then
    result.andExpect(status().isCreated());
    assertThat(JsonPath.<Integer>read(content(result), "$.version")).isZero();
    assertThat(
            ADMIN_JDBC.queryForObject(
                "SELECT status FROM issuer.projects WHERE id = ?", String.class, projectId))
        .isEqualTo("REJECTED");
    assertCounts(1, 1, 1);
  }

  @ParameterizedTest
  @ValueSource(strings = {"SUBMITTED", "UNDER_REVIEW", "APPROVED", "IN_PROGRESS", "COMPLETED"})
  void DRAFT_보완_요청_반려가_아닌_새_요청은_올린_뒤_422_COMMON_007이고_올린_객체를_지운다(String projectStatus)
      throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId), projectStatus);

    // when
    ResultActions result = upload(userId, "key-1", projectId, "OTHER", TestDocuments.pdf(64));

    // then
    expectProblem(result, 422, "COMMON-007");
    then(objectStorage).should().put(anyString(), any(), anyLong(), anyString());
    then(objectStorage).should().delete(anyString());
    assertCounts(0, 0, 0);
  }

  @Test
  void 처음_201_뒤_사업이_제출돼도_같은_키_같은_파일_재요청은_처음_결과_201이다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId), "DRAFT");
    byte[] content = TestDocuments.pdf(128);
    String first = content(upload(userId, "key-1", projectId, "OTHER", content));
    ADMIN_JDBC.update("UPDATE issuer.projects SET status = 'SUBMITTED' WHERE id = ?", projectId);

    // when
    ResultActions retry = upload(userId, "key-1", projectId, "OTHER", content);
    ResultActions newRequest = upload(userId, "key-2", projectId, "OTHER", content);

    // then
    retry.andExpect(status().isCreated());
    assertThat(content(retry)).isEqualTo(first);
    expectProblem(newRequest, 422, "COMMON-007");
    assertCounts(1, 1, 1);
  }

  @Test
  void 남의_사업과_없는_사업은_같은_404_본문이고_업로드하지_않는다() throws Exception {
    // given
    long owner = createUser("ceo01", "ACTIVE");
    long stranger = createUser("ceo02", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", owner), "DRAFT");

    // when
    ResultActions notMember = upload(stranger, "key-1", projectId, "OTHER", TestDocuments.pdf(64));
    ResultActions missing =
        upload(stranger, "key-2", UUID.randomUUID(), "OTHER", TestDocuments.pdf(64));

    // then
    expectProblem(notMember, 404, "COMMON-004");
    expectProblem(missing, 404, "COMMON-004");
    assertThat(withoutInstance(content(missing))).isEqualTo(withoutInstance(content(notMember)));
    assertCounts(0, 0, 0);
    then(objectStorage).should(never()).put(anyString(), any(), anyLong(), anyString());
  }

  @Test
  void 비활성_사용자면_403_AUTH_002이고_업로드하지_않는다() throws Exception {
    // given
    long userId = createUser("ceo01", "INACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId), "DRAFT");

    // when
    ResultActions result = upload(userId, "key-1", projectId, "OTHER", TestDocuments.pdf(64));

    // then
    expectProblem(result, 403, "AUTH-002");
    assertCounts(0, 0, 0);
    then(objectStorage).should(never()).put(anyString(), any(), anyLong(), anyString());
  }

  @Test
  void 사전_확인_뒤_사업이_제출되면_422_COMMON_007이고_올린_객체를_지운다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId), "DRAFT");
    Answer<?> real = realAnswer(objectStorage);
    willAnswer(
            invocation -> {
              Object stored = real.answer(invocation);
              ADMIN_JDBC.update(
                  "UPDATE issuer.projects SET status = 'SUBMITTED' WHERE id = ?", projectId);
              return stored;
            })
        .given(objectStorage)
        .put(anyString(), any(), anyLong(), anyString());

    // when
    ResultActions result = upload(userId, "key-1", projectId, "OTHER", TestDocuments.pdf(64));

    // then
    expectProblem(result, 422, "COMMON-007");
    then(objectStorage).should().put(anyString(), any(), anyLong(), anyString());
    then(objectStorage).should().delete(anyString());
    assertCounts(0, 0, 0);
  }

  @Test
  void 같은_키_같은_파일을_다시_보내면_같은_응답이고_객체는_하나만_남는다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID projectId = createProject(createCompany("1234567890", userId), "DRAFT");
    byte[] content = TestDocuments.pdf(128);
    String first = content(upload(userId, "key-1", projectId, "OTHER", content));

    // when
    ResultActions retry = upload(userId, "key-1", projectId, "OTHER", content);

    // then
    retry.andExpect(status().isCreated());
    assertThat(content(retry)).isEqualTo(first);
    then(objectStorage).should(times(2)).put(anyString(), any(), anyLong(), anyString());
    assertCounts(1, 1, 1);
  }

  @Test
  void 다른_사용자가_같은_사업_같은_종류를_동시에_올리면_사업_행_잠금에서_기다려_version이_겹치지_않는다() throws Exception {
    // given
    long first = createUser("ceo01", "ACTIVE");
    long second = createUser("ceo02", "ACTIVE");
    UUID companyId = createCompany("1234567890", first);
    addMember(companyId, second);
    UUID projectId = createProject(companyId, "DRAFT");
    AtomicInteger calls = new AtomicInteger();
    AtomicInteger holderPid = new AtomicInteger();
    AtomicInteger waiterPid = new AtomicInteger();
    CountDownLatch held = new CountDownLatch(1);
    CountDownLatch waiterArrived = new CountDownLatch(1);
    CountDownLatch release = new CountDownLatch(1);
    Answer<?> real = realAnswer(projectRepository);
    willAnswer(
            invocation -> {
              if (calls.getAndIncrement() == 0) {
                Object status = real.answer(invocation);
                holderPid.set(backendPid());
                held.countDown();
                release.await(10, TimeUnit.SECONDS);
                return status;
              }
              waiterPid.set(backendPid());
              waiterArrived.countDown();
              return real.answer(invocation);
            })
        .given(projectRepository)
        .findStatusByIdForNoKeyUpdate(projectId);
    ExecutorService executor = Executors.newFixedThreadPool(2);
    List<ResultActions> results;
    boolean blocked;
    try {
      // when
      Future<ResultActions> holder =
          executor.submit(
              () -> upload(first, "key-1", projectId, "OTHER", TestDocuments.pdf(64, 1)));
      assertThat(held.await(10, TimeUnit.SECONDS)).isTrue();
      Future<ResultActions> waiter =
          executor.submit(
              () -> upload(second, "key-2", projectId, "OTHER", TestDocuments.pdf(64, 2)));
      assertThat(waiterArrived.await(10, TimeUnit.SECONDS)).isTrue();
      blocked = awaitBlockedBy(waiterPid.get(), holderPid.get());
      release.countDown();
      results = List.of(holder.get(30, TimeUnit.SECONDS), waiter.get(30, TimeUnit.SECONDS));
    } finally {
      release.countDown();
      executor.shutdownNow();
    }

    // then
    assertThat(blocked).isTrue();
    assertThat(results)
        .extracting(result -> result.andReturn().getResponse().getStatus())
        .containsExactly(201, 201);
    assertThat(
            ADMIN_JDBC.queryForList(
                "SELECT version FROM issuer.project_documents ORDER BY version", Integer.class))
        .containsExactly(0, 1);
    assertCounts(2, 2, 2);
  }

  private long createUser(String loginId, String status) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.users (login_id, role, status) VALUES (?, 'USER', ?) RETURNING id",
        Long.class,
        loginId,
        status);
  }

  private UUID createCompany(String businessNumber, long ownerId) {
    UUID companyId =
        ADMIN_JDBC.queryForObject(
            "INSERT INTO issuer.companies (business_number, name, status)"
                + " VALUES (?, '원코인', 'APPROVED') RETURNING id",
            UUID.class,
            businessNumber);
    addMember(companyId, ownerId);
    return companyId;
  }

  private void addMember(UUID companyId, long userId) {
    ADMIN_JDBC.update(
        "INSERT INTO issuer.company_members (company_id, user_id, role) VALUES (?, ?, 'OWNER')",
        companyId,
        userId);
  }

  private UUID createProject(UUID companyId, String status) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.projects"
            + " (company_id, name, summary, funding_purpose, business_cost, status)"
            + " VALUES (?, 'WattON Biz', '요약', '외주 생산', 1000, ?) RETURNING id",
        UUID.class,
        companyId,
        status);
  }

  private int backendPid() {
    return issuerJdbc.queryForObject("SELECT pg_backend_pid()", Integer.class);
  }

  private static Answer<?> realAnswer(Object spy) {
    return mockingDetails(spy).getMockCreationSettings().getDefaultAnswer();
  }

  private ResultActions upload(
      long userId, String key, UUID projectId, String documentType, byte[] content)
      throws Exception {
    return mockMvc.perform(
        multipart(URL, projectId)
            .file(new MockMultipartFile("file", "사업계획서.pdf", "application/pdf", content))
            .part(TestDocuments.documentType(documentType))
            .header(
                HttpHeaders.AUTHORIZATION,
                "Bearer " + jwtTokenProvider.issue(userId, "USER").value())
            .header("Idempotency-Key", key));
  }

  private void assertCounts(int documents, int records, int objects) {
    assertThat(count("issuer.project_documents")).isEqualTo(documents);
    assertThat(count("issuer.idempotency_records")).isEqualTo(records);
    assertThat(objectKeys()).hasSize(objects);
  }

  private int count(String table) {
    return ADMIN_JDBC.queryForObject("SELECT count(*) FROM " + table, Integer.class);
  }

  private static String withoutInstance(String problem) {
    return problem.replaceAll("\"instance\":\"[^\"]*\",?", "");
  }

  private static String content(ResultActions result) throws Exception {
    return result.andReturn().getResponse().getContentAsString();
  }
}
