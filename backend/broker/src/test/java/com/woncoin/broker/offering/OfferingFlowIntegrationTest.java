package com.woncoin.broker.offering;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.BDDMockito.given;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.global.storage.ObjectStorage;
import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.common.security.JwtTokenProvider;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.ObjectMapper;

@TestPropertySource(
    properties = "MTS_BROKER_SERVICE_TOKEN=mts-test-service-token-for-local-http-only")
@TestPropertySource(
    properties =
        "BROKER_TRADING_SUPPORT_APPROVALS={\"95000000-0000-4000-8000-000000000023\":\"new-approval\"}")
class OfferingFlowIntegrationTest extends IntegrationTestSupport {

  @Autowired private MockMvc mvc;
  @Autowired private JdbcTemplate jdbc;
  @Autowired private JwtTokenProvider tokens;
  @Autowired private ObjectMapper mapper;
  @MockitoBean private ObjectStorage storage;

  private long staff;
  private String authorization;
  private UUID application;
  private Instant now;

  @BeforeEach
  void prepareStaffAndApplication() {
    now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
    staff =
        jdbc.queryForObject(
            """
            INSERT INTO broker.users (login_id, role, status) VALUES ('offering-test', 'STAFF', 'ACTIVE')
            RETURNING id
            """,
            Long.class);
    authorization = "Bearer " + tokens.issue(staff, "STAFF").value();
    UUID review =
        insert(
            """
            INSERT INTO broker.project_reviews (external_project_id, status)
            VALUES (gen_random_uuid(), 'APPROVED') RETURNING id
            """);
    application =
        insert(
            """
            INSERT INTO broker.issuance_applications (review_id, desired_quantity, desired_unit_price, status)
            VALUES (?, 10000, 10000, 'APPROVED') RETURNING id
            """,
            review);
    jdbc.update(
        """
        INSERT INTO broker.investment_contracts
          (application_id, version, terms_ref, accepted_at, status, accepted_by)
        VALUES (?, 1, 'terms-v1', now(), 'ACCEPTED', 100)
        """,
        application);
  }

  @Test
  void 신고에_첨부한_설명서는_공개_후_투자자가_다운로드한다() throws Exception {
    // given
    UUID id = offering("DRAFT");
    String base = "/api/v1/offerings/" + id;
    String investorFile = "/api/v1/internal/mts/offerings/" + id + "/disclosure";
    String mtsToken = "Bearer mts-test-service-token-for-local-http-only";
    jdbc.update(
        "UPDATE broker.offerings SET disclosure_version=0, disclosure_ref=NULL WHERE id=?", id);
    var file = pdf("filing", "filing");
    var disclosure = pdf("disclosure", "disclosure");
    var valuation = pdf("ipValuation", "ip");
    var stored = new java.util.HashMap<String, byte[]>();
    org.mockito.BDDMockito.willAnswer(
            call -> {
              var stream = call.getArgument(1, java.io.InputStream.class);
              stored.put(call.getArgument(0), stream.readAllBytes());
              return null;
            })
        .given(storage)
        .put(
            anyString(),
            org.mockito.ArgumentMatchers.any(),
            org.mockito.ArgumentMatchers.anyLong(),
            anyString());
    given(storage.get(anyString())).willAnswer(call -> stored.get(call.getArgument(0)));

    // when
    mvc.perform(multipart(base + "/filing-results").file(file))
        .andExpect(status().isUnauthorized());
    var invalid = new MockMultipartFile("filing", "invalid.pdf", "application/pdf", new byte[] {1});
    upload(base + "/filing-results", "filing", invalid, disclosure)
        .andExpect(status().isBadRequest());
    upload(base + "/filing-results", "missing", file).andExpect(status().isBadRequest());
    upload(base + "/filing-results", "filing", file, disclosure, valuation)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("FILING_APPROVED"));
    upload(base + "/filing-results", "filing", file, disclosure, valuation)
        .andExpect(status().isOk());
    upload(base + "/filing-results", "another-filing", file, disclosure, valuation)
        .andExpect(status().isConflict());
    mvc.perform(get(base + "/filing-results").header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.effectiveStatus").value("EFFECTIVE"))
        .andExpect(jsonPath("$.attachments.length()").value(3))
        .andExpect(jsonPath("$.attachments[2].type").value("IP_VALUATION"));
    mvc.perform(
            get(base + "/filing-results/attachments/IP_VALUATION")
                .header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.content()
                .bytes(valuation.getBytes()));
    mvc.perform(get(base + "/filing-results/file").header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk());
    mvc.perform(get(base + "/disclosures/file").header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk());
    mvc.perform(get(investorFile).header(HttpHeaders.AUTHORIZATION, mtsToken))
        .andExpect(status().isNotFound());
    long latest =
        jdbc.queryForObject("SELECT version FROM broker.offerings WHERE id=?", Long.class, id);
    command(base + "/publications", "stale", "{\"expectedVersion\":" + (latest - 1) + "}")
        .andExpect(status().isConflict());
    command(base + "/publications", "latest", "{\"expectedVersion\":" + latest + "}")
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("PUBLISHED"));

    // then
    assertThat(
            jdbc.queryForObject(
                """
                SELECT count(*) FROM broker.offering_filings f
                JOIN broker.offering_filing_attachments a ON a.filing_id=f.id
                WHERE f.offering_id=? AND f.submitted_at=f.effective_at
                """,
                Long.class,
                id))
        .isEqualTo(3);
    mvc.perform(get(base + "/publications").header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.publicationStatus").value("COMPLETE"))
        .andExpect(jsonPath("$.targetQuantity").value("10000"))
        .andExpect(jsonPath("$.unitPrice").value("10000"))
        .andExpect(jsonPath("$.subscriptionLimit").value("3000"))
        .andExpect(jsonPath("$.marginRateBps").value(10000))
        .andExpect(jsonPath("$.settlement").doesNotExist())
        .andExpect(jsonPath("$.history[0].action").value("DISCLOSURE_REGISTERED"));
    mvc.perform(
            get(base + "/publications")
                .param("includeSettlement", "true")
                .header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.settlement.subscriptionCount").value("0"))
        .andExpect(jsonPath("$.settlement.requestedQuantity").value("0"));
    mvc.perform(get(investorFile)).andExpect(status().isUnauthorized());
    mvc.perform(get(investorFile).header(HttpHeaders.AUTHORIZATION, mtsToken))
        .andExpect(status().isOk())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.content()
                .bytes(disclosure.getBytes()));
    upload(base + "/filing-results", "after-publication", file, disclosure)
        .andExpect(status().isConflict());
  }

  private static MockMultipartFile pdf(String part, String content) {
    return new MockMultipartFile(
        part,
        "original.pdf",
        "application/pdf",
        ("%PDF-1.7 " + content).getBytes(StandardCharsets.UTF_8));
  }

  private ResultActions upload(String path, String key, MockMultipartFile... files)
      throws Exception {
    var request = multipart(path);
    for (var file : files) {
      request.file(file);
    }
    return mvc.perform(
        request.header(HttpHeaders.AUTHORIZATION, authorization).header("Idempotency-Key", key));
  }

  @Test
  void 첨부_저장에_실패하면_신고를_확정하지_않는다() throws Exception {
    // given
    UUID id = offering("DRAFT");
    String path = "/api/v1/offerings/" + id + "/filing-results";
    org.mockito.BDDMockito.willDoNothing()
        .willThrow(
            new com.woncoin.common.exception.BusinessException(
                com.woncoin.common.exception.CommonErrorCode.SERVICE_UNAVAILABLE))
        .given(storage)
        .put(
            anyString(),
            org.mockito.ArgumentMatchers.any(),
            org.mockito.ArgumentMatchers.anyLong(),
            anyString());

    // when
    upload(path, "failed", pdf("filing", "file"), pdf("disclosure", "disclosure"))
        .andExpect(status().isServiceUnavailable());

    // then
    assertThat(
            jdbc.queryForObject("SELECT status FROM broker.offerings WHERE id=?", String.class, id))
        .isEqualTo("DRAFT");
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.offering_filings WHERE offering_id=?", Long.class, id))
        .isZero();
    org.mockito.Mockito.verify(storage, org.mockito.Mockito.times(2)).delete(anyString());
  }

  @Test
  void 기존_단일_PDF_신고는_첨부_목록과_기존_주소로_조회한다() throws Exception {
    // given
    UUID id = offering("FILING_APPROVED");
    jdbc.update(
        """
        INSERT INTO broker.offering_filings
          (offering_id, external_reference, decision, submitted_at, effective_at, document_ref)
        VALUES (?, 'LEGACY', 'APPROVED', now(), now(), 'legacy.pdf')
        """,
        id);
    byte[] content = pdf("filing", "legacy").getBytes();
    given(storage.get("legacy.pdf")).willReturn(content);
    String path = "/api/v1/offerings/" + id + "/filing-results";

    // when
    var detail = mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, authorization));
    var download =
        mvc.perform(get(path + "/file").header(HttpHeaders.AUTHORIZATION, authorization));

    // then
    detail
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.attachments.length()").value(1))
        .andExpect(jsonPath("$.attachments[0].fileUrl").value(path + "/file"));
    download
        .andExpect(status().isOk())
        .andExpect(
            org.springframework.test.web.servlet.result.MockMvcResultMatchers.content()
                .bytes(content));
  }

  @Test
  void 공모_제목을_저장하고_중복_요청에_같은_응답을_반환한다() throws Exception {
    // given
    String request = createBody();
    // when
    String original =
        command("/api/v1/offerings", "create", request)
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    String replay =
        command("/api/v1/offerings", "create", request)
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    // then
    assertThat(mapper.readTree(replay)).isEqualTo(mapper.readTree(original));
    assertThat(
            jdbc.queryForList(
                "SELECT title FROM broker.offerings WHERE application_id = ?",
                String.class,
                application))
        .containsExactly("WattON demo");
    assertThat(
            jdbc.queryForList(
                """
                SELECT e.payload->>'offeringId' FROM broker.integration_outboxes e
                JOIN broker.issuance_applications a ON a.id = ?
                JOIN broker.project_reviews r ON r.id = a.review_id
                WHERE e.event_type = 'PROJECT_OFFERING_LINKED'
                  AND e.aggregate_id = r.external_project_id::text
                  AND e.payload->>'projectId' = e.aggregate_id
                  AND e.payload->>'linkedAt' IS NOT NULL
                """,
                String.class,
                application))
        .containsExactly(mapper.readTree(original).path("offeringId").asString());
    mvc.perform(
            get("/api/v1/issuance-applications")
                .param("status", "APPROVED")
                .header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk())
        .andExpect(
            jsonPath("$.items[?(@.applicationId == '%s')].offeringId".formatted(application))
                .value(
                    org.hamcrest.Matchers.hasItem(
                        mapper.readTree(original).path("offeringId").asString())));
    command("/api/v1/offerings", "create", request.replace("WattON demo", "Other title"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("COMMON-006"));
    command("/api/v1/offerings", "another-key", request)
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("COMMON-005"));
  }

  @Test
  void 동일_공모_요청이_동시에_와도_한_건만_생성한다() throws Exception {
    // given
    var gate = new CountDownLatch(1);
    String body = createBody();
    // when
    try (var pool = Executors.newFixedThreadPool(2)) {
      var first =
          pool.submit(() -> {
            gate.await();
            return command("/api/v1/offerings", "same", body)
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();
          });
      var second =
          pool.submit(() -> {
            gate.await();
            return command("/api/v1/offerings", "same", body)
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();
          });
      gate.countDown();
      // then
      assertThat(mapper.readTree(first.get(10, TimeUnit.SECONDS)))
          .isEqualTo(mapper.readTree(second.get(10, TimeUnit.SECONDS)));
      assertThat(
              jdbc.queryForObject(
                  "SELECT count(*) FROM broker.offerings WHERE application_id = ?",
                  Long.class,
                  application))
          .isEqualTo(1);
    }
  }

  @Test
  void 공모_요청은_직원_권한과_문자열_금액과_멱등_키를_검증한다() throws Exception {
    // given
    String body = createBody();
    // when
    var anonymous =
        mvc.perform(
            post("/api/v1/offerings").contentType(MediaType.APPLICATION_JSON).content(body));
    var missingKey =
        mvc.perform(
            post("/api/v1/offerings")
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    var numericQuantity =
        command("/api/v1/offerings", "numeric", body.replace("\"10000\"", "10000"));
    jdbc.update("UPDATE broker.users SET status = 'INACTIVE' WHERE id = ?", staff);
    var inactive = command("/api/v1/offerings", "inactive", body);
    // then
    anonymous.andExpect(status().isUnauthorized());
    missingKey.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("COMMON-001"));
    numericQuantity
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.code").value("COMMON-001"));
    inactive.andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("COMMON-003"));
  }

  @Test
  void 발행_신청의_승인과_최신_계약_동의를_확인한다() throws Exception {
    // given
    jdbc.update(
        """
        INSERT INTO broker.investment_contracts (application_id, version, terms_ref, status)
        VALUES (?, 2, 'terms-v2', 'PROPOSED')
        """,
        application);
    // when
    var result = command("/api/v1/offerings", "not-accepted", createBody());
    // then
    result
        .andExpect(status().isUnprocessableContent())
        .andExpect(jsonPath("$.code").value("COMMON-007"));
  }

  @Test
  void 신고_효력과_설명서와_버전이_확인되면_공모를_공개한다() throws Exception {
    // given
    UUID offering = offering("FILING_APPROVED");
    String path = "/api/v1/offerings/" + offering + "/publications";
    jdbc.update(
        """
        INSERT INTO broker.offering_filings (offering_id, external_reference, decision, effective_at)
        VALUES (?, 'FILING-01', 'APPROVED', now() + interval '1 day')
        """,
        offering);
    // when
    var pending = command(path, "publish", "{\"expectedVersion\":0}");
    jdbc.update(
        "UPDATE broker.offering_filings SET effective_at = now() - interval '1 day' WHERE offering_id = ?",
        offering);
    var stale = command(path, "stale", "{\"expectedVersion\":1}");
    var published = command(path, "publish", "{\"expectedVersion\":0}");
    // then
    pending.andExpect(status().isUnprocessableContent());
    stale.andExpect(status().isConflict());
    published
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("PUBLISHED"))
        .andExpect(jsonPath("$.publicAt").isString());
    command(path, "publish", "{\"expectedVersion\":0}").andExpect(status().isOk());
    assertThat(
            jdbc.queryForObject(
                "SELECT version FROM broker.offerings WHERE id = ?", Long.class, offering))
        .isEqualTo(1);
  }

  @Test
  void 청약_목록을_공모와_상태로_제한하고_페이지와_문자열_수량을_반환한다() throws Exception {
    // given
    UUID offering = offering("PUBLISHED");
    UUID institution =
        insert(
            "INSERT INTO broker.institutions (institution_code) VALUES (?) RETURNING id",
            UUID.randomUUID().toString());
    UUID investor = insert("INSERT INTO broker.investors DEFAULT VALUES RETURNING id");
    UUID account =
        insert(
            "INSERT INTO broker.securities_accounts (investor_id, institution_id) VALUES (?, ?) RETURNING id",
            investor,
            institution);
    UUID ack =
        insert(
            "INSERT INTO broker.disclosure_acks (account_id, offering_id, disclosure_version) VALUES (?, ?, 1) RETURNING id",
            account,
            offering);
    jdbc.update(
        """
        INSERT INTO broker.subscriptions (account_id, offering_id, acknowledgment_id, quantity, required_margin, status)
        VALUES (?, ?, ?, 99999999999999999999, 0, 'VALID'), (?, ?, ?, 1, 0, 'INVALID')
        """,
        account,
        offering,
        ack,
        account,
        offering,
        ack);
    String path = "/api/v1/offerings/" + offering + "/subscriptions";
    // when
    var filtered =
        mvc.perform(
            get(path)
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .param("status", "VALID")
                .param("page", "0")
                .param("size", "1"));
    var empty =
        mvc.perform(
            get(path).header(HttpHeaders.AUTHORIZATION, authorization).param("status", "RECEIVED"));
    var missing =
        mvc.perform(
            get("/api/v1/offerings/" + UUID.randomUUID() + "/subscriptions")
                .header(HttpHeaders.AUTHORIZATION, authorization));
    // then
    filtered
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].quantity").value("99999999999999999999"))
        .andExpect(jsonPath("$.items[0].status").value("VALID"))
        .andExpect(jsonPath("$.totalCount").value(1));
    empty
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items").isEmpty())
        .andExpect(jsonPath("$.page").value(0))
        .andExpect(jsonPath("$.size").value(20));
    missing.andExpect(status().isNotFound());
  }

  @Test
  void 서버에_등록한_거래지원_참조와_발행_대사가_확인된_종목만_거래를_개시한다() throws Exception {
    // given
    UUID offering = offering("COMPLETED");
    UUID security =
        insert(
            """
            INSERT INTO broker.securities (id, offering_id, security_code, name, fee_rate_bps, lifecycle_status)
            VALUES (?, ?, ?, 'WattON', 20, 'ISSUED') RETURNING id
            """,
            UUID.fromString("95000000-0000-4000-8000-000000000023"),
            offering,
            UUID.randomUUID().toString());
    UUID allocation =
        insert(
            "INSERT INTO broker.allocation_runs (offering_id, status) VALUES (?, 'CONFIRMED') RETURNING id",
            offering);
    UUID reconciliation =
        insert(
            """
            INSERT INTO broker.payment_reconciliation_runs (allocation_run_id, status)
            VALUES (?, 'CONFIRMED') RETURNING id
            """,
            allocation);
    UUID registration =
        insert(
            """
            INSERT INTO broker.electronic_registrations
              (allocation_run_id, payment_reconciliation_id, status)
            VALUES (?, ?, 'APPROVED') RETURNING id
            """,
            allocation,
            reconciliation);
    jdbc.update(
        """
        INSERT INTO broker.initial_issuances
          (security_id, registration_id, approved_total, allocation_run_id, status, ledger_status, reconciled_at)
        VALUES (?, ?, 10000, ?, 'COMPLETED', 'APPLIED', now())
        """,
        security,
        registration,
        allocation);
    String path = "/api/v1/securities/" + security + "/trading-activations";
    // when
    var staleApproval =
        command(path, "old", "{\"supportReference\":\"old-approval\",\"expectedVersion\":0}");
    String activate = "{\"supportReference\":\"new-approval\",\"expectedVersion\":0}";
    var opened = command(path, "open", activate);
    // then
    staleApproval.andExpect(status().isUnprocessableContent());
    opened
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("OPEN"))
        .andExpect(jsonPath("$.openedAt").isString());
    command(path, "open", activate).andExpect(status().isOk());
    command(path, "open-twice", activate).andExpect(status().isConflict());
    assertThat(
            jdbc.queryForObject(
                "SELECT version FROM broker.securities WHERE id = ?", Long.class, security))
        .isEqualTo(1);
  }

  private UUID offering(String status) {
    return insert(
        """
        INSERT INTO broker.offerings
          (application_id, target_quantity, unit_price, subscription_limit, margin_rate_bps,
           opens_at, closes_at, status, title, disclosure_version, disclosure_ref)
        VALUES (?, 10000, 10000, 3000, 10000, now() + interval '2 days', now() + interval '3 days',
                ?, 'WattON demo', 1, 'disclosure-v1') RETURNING id
        """,
        application,
        status);
  }

  private String createBody() {
    return """
    {"applicationId":"%s","title":"WattON demo","targetQuantity":"10000","unitPrice":"10000",
     "subscriptionLimit":"3000","marginRateBps":10000,"opensAt":"%s","closesAt":"%s"}
    """
        .formatted(application, now.plus(1, ChronoUnit.DAYS), now.plus(2, ChronoUnit.DAYS));
  }

  private UUID insert(String sql, Object... args) {
    return jdbc.queryForObject(sql, UUID.class, args);
  }

  private ResultActions command(String path, String key, String content) throws Exception {
    return mvc.perform(
        post(path)
            .header(HttpHeaders.AUTHORIZATION, authorization)
            .header("Idempotency-Key", key)
            .contentType(MediaType.APPLICATION_JSON)
            .content(content));
  }
}
