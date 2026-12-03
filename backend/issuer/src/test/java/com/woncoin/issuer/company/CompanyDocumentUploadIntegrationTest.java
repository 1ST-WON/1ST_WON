package com.woncoin.issuer.company;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.BDDMockito.then;
import static org.mockito.BDDMockito.willAnswer;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.mockingDetails;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.issuer.auth.repository.UserRepository;
import com.woncoin.issuer.company.repository.CompanyDocumentRepository;
import com.woncoin.issuer.company.repository.CompanyRepository;
import com.woncoin.issuer.global.storage.ObjectStorage;
import com.woncoin.issuer.global.storage.TestDocuments;
import com.woncoin.issuer.global.support.StorageIntegrationTestSupport;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.mockito.stubbing.Answer;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.TransactionSystemException;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@ExtendWith(OutputCaptureExtension.class)
class CompanyDocumentUploadIntegrationTest extends StorageIntegrationTestSupport {

  private static final String URL = "/api/v1/companies/{companyId}/documents";
  private static final String ROUTE = "/api/v1/companies/{companyId}/documents";
  private static final String ORIGINAL_NAME = "홍길동_사업자등록증.pdf";
  private static final String KEY_PATTERN =
      "^company-documents/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.%s$";

  @Autowired private MockMvc mockMvc;
  @Autowired private JwtTokenProvider jwtTokenProvider;
  @Autowired private JdbcTemplate issuerJdbc;

  @MockitoSpyBean private ObjectStorage objectStorage;
  @MockitoSpyBean private UserRepository userRepository;
  @MockitoSpyBean private CompanyRepository companyRepository;
  @MockitoSpyBean private CompanyDocumentRepository companyDocumentRepository;
  @MockitoSpyBean private PlatformTransactionManager transactionManager;

  @Test
  void 멤버가_PDF를_처음_올리면_201_version_0이고_행과_객체와_멱등_기록이_저장된다(CapturedOutput output) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "PENDING", userId);
    byte[] content = TestDocuments.pdf(4096);

    // when
    ResultActions result = upload(userId, "key-1", companyId, "BUSINESS_REGISTRATION", content);

    // then
    result.andExpect(status().isCreated());
    String body = content(result);
    String documentId = JsonPath.read(body, "$.documentId");
    assertThat(JsonPath.<String>read(body, "$.documentType")).isEqualTo("BUSINESS_REGISTRATION");
    assertThat(JsonPath.<Integer>read(body, "$.version")).isZero();
    Map<String, Object> row =
        ADMIN_JDBC.queryForMap(
            "SELECT company_id, document_type, version, object_ref, checksum, uploaded_at,"
                + " uploaded_by FROM issuer.company_documents WHERE id = ?::uuid",
            documentId);
    assertThat(row)
        .containsEntry("company_id", companyId)
        .containsEntry("document_type", "BUSINESS_REGISTRATION")
        .containsEntry("version", 0)
        .containsEntry("checksum", TestDocuments.sha256(content))
        .containsEntry("uploaded_by", userId);
    assertThat(Instant.parse(JsonPath.read(body, "$.uploadedAt")))
        .isEqualTo(((Timestamp) row.get("uploaded_at")).toInstant());
    String objectRef = (String) row.get("object_ref");
    assertThat(objectRef).matches(KEY_PATTERN.formatted("pdf"));
    assertThat(objectKeys()).containsExactly(objectRef);
    assertThat(object(objectRef)).isEqualTo(content);
    assertThat(contentType(objectRef)).isEqualTo("application/pdf");
    Map<String, Object> record =
        ADMIN_JDBC.queryForMap(
            "SELECT actor_id, route, response_code FROM issuer.idempotency_records");
    assertThat(record)
        .containsEntry("actor_id", String.valueOf(userId))
        .containsEntry("route", ROUTE)
        .containsEntry("response_code", 201);
    assertThat(output).doesNotContain(ORIGINAL_NAME);
  }

  @Test
  void 같은_종류를_다른_키로_다시_올리면_version_1이고_다른_종류는_version_0부터다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);
    upload(userId, "key-1", companyId, "BUSINESS_REGISTRATION", TestDocuments.pdf(64, 1))
        .andExpect(status().isCreated());

    // when
    ResultActions second =
        upload(userId, "key-2", companyId, "BUSINESS_REGISTRATION", TestDocuments.pdf(64, 2));
    ResultActions otherType =
        upload(userId, "key-3", companyId, "FINANCIAL_STATEMENT", TestDocuments.pdf(64, 3));

    // then
    second.andExpect(status().isCreated());
    otherType.andExpect(status().isCreated());
    assertThat(JsonPath.<Integer>read(content(second), "$.version")).isEqualTo(1);
    assertThat(JsonPath.<Integer>read(content(otherType), "$.version")).isZero();
    assertCounts(3, 3, 3);
  }

  @Test
  void 다른_기업의_같은_종류는_version을_따로_센다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID first = createCompany("1234567890", "APPROVED", userId);
    UUID second = createCompany("1234567891", "APPROVED", userId);
    upload(userId, "key-1", first, "OTHER", TestDocuments.pdf(64)).andExpect(status().isCreated());

    // when
    ResultActions result = upload(userId, "key-2", second, "OTHER", TestDocuments.pdf(64));

    // then
    result.andExpect(status().isCreated());
    assertThat(JsonPath.<Integer>read(content(result), "$.version")).isZero();
  }

  @ParameterizedTest
  @MethodSource("imageFormats")
  void JPG와_PNG는_시그니처대로_확장자와_Content_Type이_정해진다(
      byte[] content, String extension, String contentType) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);

    // when
    ResultActions result = upload(userId, "key-1", companyId, "CORPORATE_REGISTRY", content);

    // then
    result.andExpect(status().isCreated());
    String objectRef =
        ADMIN_JDBC.queryForObject("SELECT object_ref FROM issuer.company_documents", String.class);
    assertThat(objectRef).matches(KEY_PATTERN.formatted(extension));
    assertThat(contentType(objectRef)).isEqualTo(contentType);
  }

  static Stream<Arguments> imageFormats() {
    return Stream.of(
        Arguments.of(TestDocuments.jpg(256), "jpg", "image/jpeg"),
        Arguments.of(TestDocuments.png(256), "png", "image/png"));
  }

  @Test
  void 파일명은_png여도_내용이_PDF면_pdf로_저장한다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);
    MockMultipartFile file =
        new MockMultipartFile("file", "a.png", "image/png", TestDocuments.pdf(64));

    // when
    ResultActions result = perform(userId, "key-1", companyId, "OTHER", file);

    // then
    result.andExpect(status().isCreated());
    assertThat(objectKeys()).singleElement().asString().endsWith(".pdf");
  }

  @Test
  void 정확히_10MiB_파일은_201이다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);
    byte[] content = TestDocuments.pdf(TestDocuments.MAX_SIZE);

    // when
    ResultActions result = upload(userId, "key-1", companyId, "OTHER", content);

    // then
    result.andExpect(status().isCreated());
    assertThat(object(objectKeys().getFirst())).isEqualTo(content);
  }

  @Test
  void 형식_오류면_400_COMMON_001이고_업로드하지_않는다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);

    // when
    ResultActions result =
        upload(userId, "key-1", companyId, "OTHER", TestDocuments.bytes("not a pdf"));

    // then
    expectProblem(result, 400, "COMMON-001");
    assertCounts(0, 0, 0);
    then(objectStorage).should(never()).put(anyString(), any(), anyLong(), anyString());
  }

  @Test
  void 멤버가_아닌_기업과_없는_기업은_같은_404_본문이고_업로드하지_않는다() throws Exception {
    // given
    long owner = createUser("ceo01", "ACTIVE");
    long stranger = createUser("ceo02", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", owner);

    // when
    ResultActions notMember = upload(stranger, "key-1", companyId, "OTHER", TestDocuments.pdf(64));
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
    UUID companyId = createCompany("1234567890", "APPROVED", userId);

    // when
    ResultActions result = upload(userId, "key-1", companyId, "OTHER", TestDocuments.pdf(64));

    // then
    expectProblem(result, 403, "AUTH-002");
    assertCounts(0, 0, 0);
    then(objectStorage).should(never()).put(anyString(), any(), anyLong(), anyString());
  }

  @Test
  void 토큰의_사용자가_DB에_없으면_401_AUTH_004이고_업로드하지_않는다() throws Exception {
    // given
    long missingUserId = 999L;

    // when
    ResultActions result =
        upload(missingUserId, "key-1", UUID.randomUUID(), "OTHER", TestDocuments.pdf(64));

    // then
    expectProblem(result, 401, "AUTH-004");
    assertCounts(0, 0, 0);
    then(objectStorage).should(never()).put(anyString(), any(), anyLong(), anyString());
  }

  @Test
  void 기업_상태와_관계없이_멤버면_올릴_수_있다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID rejected = createCompany("1234567890", "REJECTED", userId);

    // when
    ResultActions result = upload(userId, "key-1", rejected, "OTHER", TestDocuments.pdf(64));

    // then
    result.andExpect(status().isCreated());
  }

  @Test
  void 같은_키_같은_파일을_다시_보내면_같은_응답이고_두_번째로_올린_객체는_지워진다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);
    byte[] content = TestDocuments.pdf(256);
    String first = content(upload(userId, "key-1", companyId, "OTHER", content));

    // when
    ResultActions retry =
        perform(
            userId,
            "key-1",
            companyId,
            "OTHER",
            new MockMultipartFile("file", "다른이름.pdf", "application/octet-stream", content));

    // then
    retry.andExpect(status().isCreated());
    assertThat(content(retry)).isEqualTo(first);
    then(objectStorage).should(times(2)).put(anyString(), any(), anyLong(), anyString());
    assertCounts(1, 1, 1);
    assertThat(objectKeys())
        .containsExactly(
            ADMIN_JDBC.queryForObject(
                "SELECT object_ref FROM issuer.company_documents", String.class));
  }

  @Test
  void 같은_키에_다른_파일이나_다른_종류면_409_COMMON_006이고_올린_객체는_지워진다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);
    upload(userId, "key-1", companyId, "OTHER", TestDocuments.pdf(256, 1))
        .andExpect(status().isCreated());

    // when
    ResultActions otherFile =
        upload(userId, "key-1", companyId, "OTHER", TestDocuments.pdf(256, 2));
    ResultActions otherType =
        upload(userId, "key-1", companyId, "FINANCIAL_STATEMENT", TestDocuments.pdf(256, 1));

    // then
    expectProblem(otherFile, 409, "COMMON-006");
    expectProblem(otherType, 409, "COMMON-006");
    assertCounts(1, 1, 1);
  }

  @Test
  void 같은_키를_다른_기업에_쓰면_409_COMMON_006이다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID first = createCompany("1234567890", "APPROVED", userId);
    UUID second = createCompany("1234567891", "APPROVED", userId);
    byte[] content = TestDocuments.pdf(256);
    upload(userId, "key-1", first, "OTHER", content).andExpect(status().isCreated());

    // when
    ResultActions result = upload(userId, "key-1", second, "OTHER", content);

    // then
    expectProblem(result, 409, "COMMON-006");
    assertCounts(1, 1, 1);
  }

  @ParameterizedTest
  @MethodSource("invalidKeys")
  void 멱등_키가_없거나_비었거나_255자를_넘으면_400_COMMON_001이고_업로드하지_않는다(String key) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);

    // when
    ResultActions result = upload(userId, key, companyId, "OTHER", TestDocuments.pdf(64));

    // then
    expectProblem(result, 400, "COMMON-001");
    assertCounts(0, 0, 0);
    then(objectStorage).should(never()).put(anyString(), any(), anyLong(), anyString());
  }

  static Stream<String> invalidKeys() {
    return Stream.of(null, "", "   ", "k".repeat(256));
  }

  @Test
  void 저장소_업로드가_실패하면_503_COMMON_009이고_같은_키로_다시_보내면_정상_처리된다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);
    willThrow(new BusinessException(CommonErrorCode.SERVICE_UNAVAILABLE))
        .willCallRealMethod()
        .given(objectStorage)
        .put(anyString(), any(), anyLong(), anyString());

    // when
    ResultActions failed = upload(userId, "key-1", companyId, "OTHER", TestDocuments.pdf(64));
    int documentsAfterFailure = count("issuer.company_documents");
    int recordsAfterFailure = count("issuer.idempotency_records");
    ResultActions retry = upload(userId, "key-1", companyId, "OTHER", TestDocuments.pdf(64));

    // then
    expectProblem(failed, 503, "COMMON-009");
    assertThat(documentsAfterFailure).isZero();
    assertThat(recordsAfterFailure).isZero();
    retry.andExpect(status().isCreated());
    assertCounts(1, 1, 1);
  }

  @Test
  void 업로드_뒤_INSERT가_실패하면_500_COMMON_999이고_올린_객체를_지운다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);
    willThrow(new DataIntegrityViolationException("simulated"))
        .given(companyDocumentRepository)
        .saveAndFlush(any());

    // when
    ResultActions result = upload(userId, "key-1", companyId, "OTHER", TestDocuments.pdf(64));

    // then
    expectProblem(result, 500, "COMMON-999");
    then(objectStorage).should().put(anyString(), any(), anyLong(), anyString());
    then(objectStorage).should().delete(anyString());
    assertCounts(0, 0, 0);
  }

  @Test
  void 삭제도_실패하면_500이고_객체가_남으며_경고_로그에_키만_남긴다(CapturedOutput output) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);
    willThrow(new DataIntegrityViolationException("simulated"))
        .given(companyDocumentRepository)
        .saveAndFlush(any());
    willThrow(new BusinessException(CommonErrorCode.SERVICE_UNAVAILABLE))
        .given(objectStorage)
        .delete(anyString());

    // when
    ResultActions result =
        perform(
            userId,
            "key-1",
            companyId,
            "OTHER",
            new MockMultipartFile("file", ORIGINAL_NAME, "application/pdf", TestDocuments.pdf(64)));

    // then
    expectProblem(result, 500, "COMMON-999");
    assertThat(count("issuer.company_documents")).isZero();
    List<String> keys = objectKeys();
    assertThat(keys).hasSize(1);
    assertThat(output).contains("WARN").contains(keys.getFirst()).doesNotContain(ORIGINAL_NAME);
  }

  @Test
  void 저장소에_써졌지만_put이_예외로_끝나면_원래_503이고_그_객체를_지운다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);
    Answer<?> real = realAnswer(objectStorage);
    willAnswer(
            invocation -> {
              real.answer(invocation);
              throw new BusinessException(CommonErrorCode.SERVICE_UNAVAILABLE);
            })
        .given(objectStorage)
        .put(anyString(), any(), anyLong(), anyString());

    // when
    ResultActions result = upload(userId, "key-1", companyId, "OTHER", TestDocuments.pdf(64));

    // then
    expectProblem(result, 503, "COMMON-009");
    then(objectStorage).should().delete(anyString());
    assertCounts(0, 0, 0);
  }

  @Test
  void 커밋은_됐는데_커밋_단계에서_예외가_나면_500이지만_행이_가리키는_객체는_남긴다(CapturedOutput output) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);
    AtomicBoolean failNextWriteCommit = new AtomicBoolean(true);
    Answer<?> real = realAnswer(transactionManager);
    willAnswer(
            invocation -> {
              TransactionStatus status = invocation.getArgument(0);
              boolean write =
                  status.isNewTransaction()
                      && !TransactionSynchronizationManager.isCurrentTransactionReadOnly();
              Object committed = real.answer(invocation);
              if (write && failNextWriteCommit.compareAndSet(true, false)) {
                throw new TransactionSystemException("simulated: commit outcome unknown");
              }
              return committed;
            })
        .given(transactionManager)
        .commit(any());

    // when
    ResultActions result = upload(userId, "key-1", companyId, "OTHER", TestDocuments.pdf(64));

    // then
    expectProblem(result, 500, "COMMON-999");
    then(objectStorage).should(never()).delete(anyString());
    String objectRef =
        ADMIN_JDBC.queryForObject("SELECT object_ref FROM issuer.company_documents", String.class);
    assertThat(objectKeys()).containsExactly(objectRef);
    assertThat(output).contains("WARN").contains(objectRef);
  }

  @Test
  void 정리_전_행_확인_조회가_실패하면_객체를_지우지_않고_키만_경고로_남긴다(CapturedOutput output) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);
    willThrow(new DataIntegrityViolationException("simulated"))
        .given(companyDocumentRepository)
        .saveAndFlush(any());
    willThrow(new QueryTimeoutException("simulated"))
        .given(companyDocumentRepository)
        .existsByObjectRef(anyString());

    // when
    ResultActions result = upload(userId, "key-1", companyId, "OTHER", TestDocuments.pdf(64));

    // then
    expectProblem(result, 500, "COMMON-999");
    then(objectStorage).should(never()).delete(anyString());
    assertThat(count("issuer.company_documents")).isZero();
    List<String> keys = objectKeys();
    assertThat(keys).hasSize(1);
    assertThat(output).contains("WARN").contains(keys.getFirst()).doesNotContain(ORIGINAL_NAME);
  }

  @Test
  void 같은_키_같은_파일이_동시에_오면_둘_다_같은_documentId로_201이고_진_쪽의_객체는_지워진다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);
    byte[] content = TestDocuments.pdf(256);
    CyclicBarrier beforeLock = new CyclicBarrier(2);
    Answer<?> real = realAnswer(userRepository);
    willAnswer(
            invocation -> {
              beforeLock.await(10, TimeUnit.SECONDS);
              return real.answer(invocation);
            })
        .given(userRepository)
        .findByIdForUpdate(userId);
    Callable<ResultActions> request = () -> upload(userId, "key-1", companyId, "OTHER", content);

    // when
    List<ResultActions> results = concurrently(request, request);

    // then
    assertThat(results)
        .extracting(result -> result.andReturn().getResponse().getStatus())
        .containsExactly(201, 201);
    assertThat(JsonPath.<String>read(content(results.get(0)), "$.documentId"))
        .isEqualTo(JsonPath.<String>read(content(results.get(1)), "$.documentId"));
    then(objectStorage).should(times(2)).put(anyString(), any(), anyLong(), anyString());
    assertCounts(1, 1, 1);
  }

  @Test
  void 다른_사용자가_같은_기업_같은_종류를_동시에_올리면_기업_행_잠금에서_기다려_version이_겹치지_않는다() throws Exception {
    // given
    long first = createUser("ceo01", "ACTIVE");
    long second = createUser("ceo02", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", first);
    addMember(companyId, second);
    AtomicInteger calls = new AtomicInteger();
    AtomicInteger holderPid = new AtomicInteger();
    AtomicInteger waiterPid = new AtomicInteger();
    CountDownLatch held = new CountDownLatch(1);
    CountDownLatch waiterArrived = new CountDownLatch(1);
    CountDownLatch release = new CountDownLatch(1);
    Answer<?> real = realAnswer(companyRepository);
    willAnswer(
            invocation -> {
              if (calls.getAndIncrement() == 0) {
                Object locked = real.answer(invocation);
                holderPid.set(backendPid());
                held.countDown();
                release.await(10, TimeUnit.SECONDS);
                return locked;
              }
              waiterPid.set(backendPid());
              waiterArrived.countDown();
              return real.answer(invocation);
            })
        .given(companyRepository)
        .lockByIdForNoKeyUpdate(companyId);
    ExecutorService executor = Executors.newFixedThreadPool(2);
    List<ResultActions> results;
    boolean blocked;
    try {
      // when
      Future<ResultActions> holder =
          executor.submit(
              () -> upload(first, "key-1", companyId, "OTHER", TestDocuments.pdf(64, 1)));
      assertThat(held.await(10, TimeUnit.SECONDS)).isTrue();
      Future<ResultActions> waiter =
          executor.submit(
              () -> upload(second, "key-2", companyId, "OTHER", TestDocuments.pdf(64, 2)));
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
                "SELECT version FROM issuer.company_documents ORDER BY version", Integer.class))
        .containsExactly(0, 1);
    assertCounts(2, 2, 2);
  }

  @Test
  void 업로드_뒤_멤버에서_빠지면_404_COMMON_004이고_올린_객체를_지운다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    UUID companyId = createCompany("1234567890", "APPROVED", userId);
    Answer<?> real = realAnswer(objectStorage);
    willAnswer(
            invocation -> {
              Object stored = real.answer(invocation);
              ADMIN_JDBC.update(
                  "DELETE FROM issuer.company_members WHERE company_id = ? AND user_id = ?",
                  companyId,
                  userId);
              return stored;
            })
        .given(objectStorage)
        .put(anyString(), any(), anyLong(), anyString());

    // when
    ResultActions result = upload(userId, "key-1", companyId, "OTHER", TestDocuments.pdf(64));

    // then
    expectProblem(result, 404, "COMMON-004");
    assertCounts(0, 0, 0);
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
    addMember(companyId, ownerId);
    return companyId;
  }

  private void addMember(UUID companyId, long userId) {
    ADMIN_JDBC.update(
        "INSERT INTO issuer.company_members (company_id, user_id, role) VALUES (?, ?, 'OWNER')",
        companyId,
        userId);
  }

  private int backendPid() {
    return issuerJdbc.queryForObject("SELECT pg_backend_pid()", Integer.class);
  }

  private static Answer<?> realAnswer(Object spy) {
    return mockingDetails(spy).getMockCreationSettings().getDefaultAnswer();
  }

  private ResultActions upload(
      long userId, String key, UUID companyId, String documentType, byte[] content)
      throws Exception {
    return perform(
        userId,
        key,
        companyId,
        documentType,
        new MockMultipartFile("file", ORIGINAL_NAME, "application/pdf", content));
  }

  private ResultActions perform(
      long userId, String key, UUID companyId, String documentType, MockMultipartFile file)
      throws Exception {
    MockMultipartHttpServletRequestBuilder request =
        multipart(URL, companyId)
            .file(file)
            .header(
                HttpHeaders.AUTHORIZATION,
                "Bearer " + jwtTokenProvider.issue(userId, "USER").value());
    if (documentType != null) {
      request.part(TestDocuments.documentType(documentType));
    }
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

  private void assertCounts(int documents, int records, int objects) {
    assertThat(count("issuer.company_documents")).isEqualTo(documents);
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
