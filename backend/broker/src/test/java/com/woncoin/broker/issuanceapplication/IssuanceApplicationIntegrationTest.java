package com.woncoin.broker.issuanceapplication;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.company.dto.CompanyReviews;
import com.woncoin.broker.global.client.IssuerCompanyClient;
import com.woncoin.broker.global.storage.ObjectStorage;
import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.common.security.JwtTokenProvider;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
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

@TestPropertySource(
    properties = "ISSUER_BROKER_SERVICE_TOKEN=" + IssuanceApplicationIntegrationTest.TOKEN)
class IssuanceApplicationIntegrationTest extends IntegrationTestSupport {
  static final String TOKEN = "test-issuer-issuance-application-events";
  private static final String APPLICATIONS = "/api/v1/issuance-applications";
  private static final String EVENTS = "/api/v1/internal/issuer/events";

  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate jdbc;
  @Autowired JwtTokenProvider tokens;
  @MockitoBean ObjectStorage storage;
  @MockitoBean IssuerCompanyClient issuer;

  @Test
  void 현재_제안의_PDF만_기업에_제공하고_직원은_이전_버전도_조회한다() throws Exception {
    // given
    var project = UUID.randomUUID();
    var review = UUID.randomUUID();
    var company = UUID.randomUUID();
    var application = UUID.randomUUID();
    approvedReview(project, review, company);
    String auth = staff();
    receive(event(UUID.randomUUID(), application, review, project, company))
        .andExpect(status().isOk());
    decide(application, auth, "approve-pdf", "{\"decision\":\"APPROVED\"}")
        .andExpect(status().isOk());
    byte[] pdf = "%PDF-contract".getBytes(StandardCharsets.US_ASCII);
    when(storage.get(anyString())).thenReturn(pdf);
    String upload = APPLICATIONS + "/" + application + "/contract-documents";
    String contracts = APPLICATIONS + "/" + application + "/contracts";
    var file = new MockMultipartFile("file", "source.pdf", "application/pdf", pdf);

    // when
    mvc.perform(
            multipart(upload)
                .file(
                    new MockMultipartFile("file", "invalid.pdf", "application/pdf", new byte[] {1}))
                .header(HttpHeaders.AUTHORIZATION, auth)
                .header("Idempotency-Key", "bad"))
        .andExpect(status().isBadRequest());
    var uploaded =
        mvc.perform(
                multipart(upload)
                    .file(file)
                    .header(HttpHeaders.AUTHORIZATION, auth)
                    .header("Idempotency-Key", "upload"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    mvc.perform(
            multipart(upload)
                .file(file)
                .header(HttpHeaders.AUTHORIZATION, auth)
                .header("Idempotency-Key", "upload"))
        .andExpect(status().isCreated())
        .andExpect(content().json(uploaded));
    var document =
        jdbc.queryForObject(
            "SELECT id FROM broker.investment_contract_documents WHERE application_id=?",
            UUID.class,
            application);
    issuerPdf(project, document, 1, project).andExpect(status().isNotFound());
    submit(contracts, auth, "invalid-doc", proposal(1, UUID.randomUUID()))
        .andExpect(status().isNotFound());
    submit(contracts, auth, "proposal-1", proposal(1, document)).andExpect(status().isCreated());
    var first = contractId(application, 1);
    issuerPdf(project, first, 1, project)
        .andExpect(status().isOk())
        .andExpect(content().bytes(pdf));
    submit(contracts, auth, "proposal-2", proposal(2, document)).andExpect(status().isCreated());
    var second = contractId(application, 2);

    // then
    issuerPdf(project, first, 1, project).andExpect(status().isNotFound());
    issuerPdf(project, second, 1, project).andExpect(status().isNotFound());
    issuerPdf(project, second, 2, UUID.randomUUID()).andExpect(status().isNotFound());
    issuerPdf(project, second, 2, project)
        .andExpect(status().isOk())
        .andExpect(content().bytes(pdf));
    mvc.perform(get(contracts + "/" + first + "/pdf").header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isOk())
        .andExpect(content().bytes(pdf));
    mvc.perform(get(contracts).header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[1].status").value("SUPERSEDED"))
        .andExpect(jsonPath("$._links.createOffering").doesNotExist());
    receive(contractEvent(project, second, true).replace("\"version\":1", "\"version\":2"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("APPLIED"));
    mvc.perform(get(contracts).header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$._links.createOffering.href").value("/api/v1/offerings"))
        .andExpect(jsonPath("$._links.propose").doesNotExist());
    issuerPdf(project, second, 2, project)
        .andExpect(status().isOk())
        .andExpect(content().bytes(pdf));
  }

  @Test
  void 직원용_상세가_요청한_경우에만_Issuer_사업_정보를_추가한다() throws Exception {
    // given
    var project = UUID.randomUUID();
    var review = UUID.randomUUID();
    var company = UUID.randomUUID();
    var application = UUID.randomUUID();
    String auth = staff();
    approvedReview(project, review, company);
    receive(event(UUID.randomUUID(), application, review, project, company))
        .andExpect(status().isOk());
    when(issuer.getProject(project))
        .thenReturn(
            new IssuerCompanyClient.Project(project, company, "사업", "요약", "외주 생산", "400000000"));
    when(issuer.get(company))
        .thenReturn(
            new CompanyReviews.CompanyState(
                company, CompanyReviews.Status.APPROVED, Instant.EPOCH, "시연 기업"));
    String path = APPLICATIONS + "/" + application;

    // when
    mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.project").doesNotExist());
    verifyNoInteractions(issuer);

    // then
    mvc.perform(get(path).param("includeProject", "true").header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.project.name").value("사업"))
        .andExpect(jsonPath("$.project.companyName").value("시연 기업"))
        .andExpect(jsonPath("$.project.businessCost").value("400000000"));
  }

  @Test
  void 희망_조건을_한_번_저장하고_활성_직원이_상세를_조회한다() throws Exception {
    // given
    var project = UUID.randomUUID();
    var review = UUID.randomUUID();
    var company = UUID.randomUUID();
    var application = UUID.randomUUID();
    String auth = staff();
    approvedReview(project, review, company);
    String submitted = preferredEvent(UUID.randomUUID(), application, review, project, company);

    // when
    receive(submitted).andExpect(status().isOk()).andExpect(jsonPath("$.outcome").value("APPLIED"));
    receive(submitted)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("DUPLICATE"));

    // then
    mvc.perform(get(APPLICATIONS + "/" + application).header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.applicationId").value(application.toString()))
        .andExpect(jsonPath("$.reviewId").value(review.toString()))
        .andExpect(jsonPath("$.projectId").value(project.toString()))
        .andExpect(jsonPath("$.status").value("SUBMITTED"))
        .andExpect(jsonPath("$.offeringId").value(nullValue()))
        .andExpect(jsonPath("$.desiredQuantity").value("250"))
        .andExpect(jsonPath("$.desiredUnitPrice").value("10000"))
        .andExpect(jsonPath("$.requestedAt").value("2026-12-05T00:00:00Z"))
        .andExpect(jsonPath("$.desiredOpensAt").value("2027-01-11T00:00:00Z"))
        .andExpect(jsonPath("$.desiredClosesAt").value("2027-01-20T00:00:00Z"))
        .andExpect(jsonPath("$.desiredMinSuccessRateBps").value(10000))
        .andExpect(jsonPath("$.applicationReason").value("초도 생산 자금"));
    mvc.perform(get(APPLICATIONS + "/" + UUID.randomUUID()).header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isNotFound())
        .andExpect(jsonPath("$.code").value("COMMON-004"));
    mvc.perform(get(APPLICATIONS + "/" + application)).andExpect(status().isUnauthorized());
    jdbc.update(
        "UPDATE broker.users SET status='INACTIVE' WHERE login_id='issuance-application-test'");
    mvc.perform(get(APPLICATIONS + "/" + application).header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("$.code").value("COMMON-003"));
  }

  @Test
  void 새_필드가_없는_기존_이벤트도_접수한다() throws Exception {
    // given
    var project = UUID.randomUUID();
    var review = UUID.randomUUID();
    var company = UUID.randomUUID();
    var application = UUID.randomUUID();
    String auth = staff();
    approvedReview(project, review, company);

    // when
    receive(event(UUID.randomUUID(), application, review, project, company))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("APPLIED"));

    // then
    mvc.perform(get(APPLICATIONS + "/" + application).header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.desiredOpensAt").value(nullValue()))
        .andExpect(jsonPath("$.desiredClosesAt").value(nullValue()))
        .andExpect(jsonPath("$.desiredMinSuccessRateBps").value(nullValue()))
        .andExpect(jsonPath("$.applicationReason").value(nullValue()));
  }

  @Test
  void 잘못된_희망_조건은_수신_기록을_남기지_않는다() throws Exception {
    // given
    var project = UUID.randomUUID();
    var review = UUID.randomUUID();
    var company = UUID.randomUUID();
    var application = UUID.randomUUID();
    approvedReview(project, review, company);
    String valid = preferredEvent(UUID.randomUUID(), application, review, project, company);

    // when
    for (String invalid :
        List.of(
            valid.replace("2027-01-20", "2027-01-11"),
            valid.replace(
                "\"desiredMinSuccessRateBps\":10000", "\"desiredMinSuccessRateBps\":10001"),
            valid.replace(
                "\"desiredMinSuccessRateBps\":10000", "\"desiredMinSuccessRateBps\":\"10000\""),
            valid.replace("초도 생산 자금", " "),
            valid.replace("applicationReason", "unexpectedReason"),
            valid.replace("\"applicationReason\":\"초도 생산 자금\"", "\"applicationReason\":null"))) {
      receive(invalid).andExpect(status().isBadRequest());
    }

    // then
    receive(valid).andExpect(status().isOk()).andExpect(jsonPath("$.outcome").value("APPLIED"));
  }

  @Test
  void 승인된_신청만_계약을_등록하고_이전_제안_버전을_대체한다() throws Exception {
    // given
    var project = UUID.randomUUID();
    var review = UUID.randomUUID();
    var company = UUID.randomUUID();
    var application = UUID.randomUUID();
    String auth = staff();
    String path = APPLICATIONS + "/" + application + "/contracts";
    approvedReview(project, review, company);
    receive(event(UUID.randomUUID(), application, review, project, company))
        .andExpect(status().isOk());
    String draft =
        """
        {"termsVersion":1,"contractDocumentId":"%s","terms":"수익 분배 조건"}
        """
            .formatted(document(application));

    // when
    submit(path, auth, "contract-1", draft).andExpect(status().isUnprocessableContent());
    decide(application, auth, "approve", "{\"decision\":\"APPROVED\"}").andExpect(status().isOk());
    var first =
        submit(path, auth, "contract-1", draft)
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.status").value("PROPOSED"))
            .andReturn()
            .getResponse()
            .getContentAsString();
    assertThat(
            submit(path, auth, "contract-1", draft)
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString())
        .isEqualTo(first);
    submit(path, auth, "contract-2", draft.replace("\"termsVersion\":1", "\"termsVersion\":2"))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.version").value(2));

    // then
    assertThat(
            jdbc.queryForList(
                """
                SELECT concat(version, ':', status, ':', terms) FROM broker.investment_contracts
                WHERE application_id=? ORDER BY version
                """,
                String.class,
                application))
        .containsExactly("1:SUPERSEDED:수익 분배 조건", "2:PROPOSED:수익 분배 조건");
    submit(path, auth, "old-version", draft).andExpect(status().isUnprocessableContent());
  }

  @Test
  void 신청을_한_번_접수하고_반려_후에는_새_신청을_받는다() throws Exception {
    // given
    var project = UUID.randomUUID();
    var review = UUID.randomUUID();
    var company = UUID.randomUUID();
    var first = UUID.randomUUID();
    var second = UUID.randomUUID();
    String submitted = event(UUID.randomUUID(), first, review, project, company);
    String auth = staff();
    approvedReview(project, review, company);

    // when
    receive(submitted).andExpect(status().isOk()).andExpect(jsonPath("$.outcome").value("APPLIED"));
    receive(submitted)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("DUPLICATE"));
    receive(event(UUID.randomUUID(), second, review, project, company))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("IGNORED"));
    mvc.perform(
            get(APPLICATIONS).param("status", "SUBMITTED").header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[?(@.applicationId == '%s')]".formatted(first)).isNotEmpty());
    decide(first, auth, "invalid", "{\"decision\":\"REJECTED\"}")
        .andExpect(status().isBadRequest());
    String reject = "{\"decision\":\"REJECTED\",\"reason\":\"신청 조건 보완 필요\"}";
    decide(first, auth, "first", reject)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("REJECTED"));
    decide(first, auth, "first", reject).andExpect(status().isOk());
    receive(event(UUID.randomUUID(), second, review, project, company))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("APPLIED"));
    decide(second, auth, "second", "{\"decision\":\"APPROVED\"}")
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("APPROVED"));

    // then
    receive(event(UUID.randomUUID(), UUID.randomUUID(), review, project, company))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("IGNORED"));
    assertThat(
            jdbc.queryForList(
                """
                SELECT concat(payload->>'applicationId', ':', payload->>'decision')
                FROM broker.integration_outboxes
                WHERE event_type='ISSUANCE_APPLICATION_DECIDED' AND aggregate_id=?
                """,
                String.class,
                project.toString()))
        .containsExactlyInAnyOrder(first + ":REJECTED", second + ":APPROVED");
    assertThat(
            jdbc.queryForObject(
                "SELECT decision_reason FROM broker.issuance_applications WHERE id=?",
                String.class,
                first))
        .isEqualTo("신청 조건 보완 필요");
  }

  @Test
  void 권한_오류와_숫자_JSON_및_다른_사업의_심사를_처리하지_않는다() throws Exception {
    // given
    var project = UUID.randomUUID();
    var review = UUID.randomUUID();
    var company = UUID.randomUUID();
    var application = UUID.randomUUID();
    var id = UUID.randomUUID();
    approvedReview(project, review, company);
    String body = event(id, application, review, project, company);

    // when
    mvc.perform(get(APPLICATIONS)).andExpect(status().isUnauthorized());
    receive(body.replace("\"250\"", "250")).andExpect(status().isBadRequest());
    receive(event(UUID.randomUUID(), application, review, UUID.randomUUID(), company))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("IGNORED"));

    // then
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.integration_inboxes WHERE event_id=?", Long.class, id))
        .isZero();
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.issuance_applications WHERE id=?",
                Long.class,
                application))
        .isZero();
  }

  @Test
  void contractRejectionCancelsApplicationAndAllowsNewSubmission() throws Exception {
    // given
    var project = UUID.randomUUID();
    var review = UUID.randomUUID();
    var company = UUID.randomUUID();
    var application = UUID.randomUUID();
    approvedReview(project, review, company);
    var contract = proposedContract(project, review, company, application);
    var rejection = contractEvent(project, contract, false);

    // when
    receive(rejection.replace("\"42\"", "42")).andExpect(status().isBadRequest());
    receive(rejection.replace("\"version\":1", "\"version\":1.0"))
        .andExpect(status().isBadRequest());
    receive(rejection).andExpect(status().isOk()).andExpect(jsonPath("$.outcome").value("APPLIED"));
    receive(rejection)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("DUPLICATE"));
    receive(contractEvent(project, contract, true))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("IGNORED"));
    mvc.perform(
            get("/api/v1/internal/issuer/projects/" + project + "/contracts")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + TOKEN)
                .header("X-Issuer-Project-Id", project.toString()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("REJECTED"))
        .andExpect(jsonPath("$.terms").value("Revenue terms"));

    // then
    assertThat(
            jdbc.queryForObject(
                "SELECT status FROM broker.issuance_applications WHERE id=?",
                String.class,
                application))
        .isEqualTo("CANCELLED");
    assertThat(
            jdbc.queryForObject(
                "SELECT concat(rejected_by, ':', rejection_reason) FROM broker.investment_contracts WHERE id=?",
                String.class,
                contract))
        .isEqualTo("42:Declined");
    assertThat(
            jdbc.queryForList(
                """
                SELECT concat(payload->>'applicationId', ':', payload->>'reason')
                FROM broker.integration_outboxes WHERE aggregate_id=? AND payload->>'decision'='CANCELLED'
                """,
                String.class,
                project.toString()))
        .containsExactly(application + ":CONTRACT_REJECTED");
    receive(event(UUID.randomUUID(), UUID.randomUUID(), review, project, company))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("APPLIED"));
  }

  @Test
  void contractAcceptanceIgnoresStaleVersionAndLaterRejection() throws Exception {
    // given
    var project = UUID.randomUUID();
    var review = UUID.randomUUID();
    var company = UUID.randomUUID();
    var application = UUID.randomUUID();
    approvedReview(project, review, company);
    var contract = proposedContract(project, review, company, application);
    var acceptance = contractEvent(project, contract, true);

    // when
    receive(acceptance.replace("\"version\":1", "\"version\":0"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("IGNORED"));
    receive(contractEvent(project, contract, true))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("APPLIED"));
    receive(contractEvent(project, contract, false))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("IGNORED"));

    // then
    assertThat(
            jdbc.queryForObject(
                "SELECT concat(status, ':', accepted_by) FROM broker.investment_contracts WHERE id=?",
                String.class,
                contract))
        .isEqualTo("ACCEPTED:42");
    assertThat(
            jdbc.queryForObject(
                "SELECT status FROM broker.issuance_applications WHERE id=?",
                String.class,
                application))
        .isEqualTo("APPROVED");
  }

  @Test
  void concurrentContractDecisionsHaveOneWinner() throws Exception {
    // given
    var project = UUID.randomUUID();
    var review = UUID.randomUUID();
    var company = UUID.randomUUID();
    var application = UUID.randomUUID();
    approvedReview(project, review, company);
    var contract = proposedContract(project, review, company, application);
    var start = new CountDownLatch(1);
    var executor = Executors.newFixedThreadPool(2);

    // when
    try {
      var acceptance =
          executor.submit(() -> {
            start.await();
            return receive(contractEvent(project, contract, true))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();
          });
      var rejection =
          executor.submit(() -> {
            start.await();
            return receive(contractEvent(project, contract, false))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();
          });
      start.countDown();
      String accepted = acceptance.get(15, TimeUnit.SECONDS);
      String rejected = rejection.get(15, TimeUnit.SECONDS);

      // then
      boolean acceptanceWon = accepted.contains("\"APPLIED\"");
      assertThat(accepted).contains(acceptanceWon ? "\"APPLIED\"" : "\"IGNORED\"");
      assertThat(rejected).contains(acceptanceWon ? "\"IGNORED\"" : "\"APPLIED\"");
      assertThat(
              jdbc.queryForObject(
                  "SELECT status FROM broker.issuance_applications WHERE id=?",
                  String.class,
                  application))
          .isEqualTo(acceptanceWon ? "APPROVED" : "CANCELLED");
    } finally {
      executor.shutdownNow();
    }
  }

  private UUID proposedContract(UUID project, UUID review, UUID company, UUID application)
      throws Exception {
    String auth = staff();
    receive(event(UUID.randomUUID(), application, review, project, company))
        .andExpect(status().isOk());
    decide(application, auth, "approve", "{\"decision\":\"APPROVED\"}").andExpect(status().isOk());
    submit(
            APPLICATIONS + "/" + application + "/contracts",
            auth,
            "contract",
            """
            {"termsVersion":1,"contractDocumentId":"%s","terms":"Revenue terms"}
            """
                .formatted(document(application)))
        .andExpect(status().isCreated());
    return jdbc.queryForObject(
        "SELECT id FROM broker.investment_contracts WHERE application_id=?",
        UUID.class,
        application);
  }

  private String contractEvent(UUID project, UUID contract, boolean accepted) {
    String action = accepted ? "accepted" : "rejected";
    return """
    {"eventId":"%s","eventType":"CONTRACT_%s","aggregateId":"%s",
    "occurredAt":"2026-12-05T00:00:00Z","payload":{"contractId":"%s","projectId":"%s",
    "version":1,"%sBy":"42","%sAt":"2026-12-05T00:00:00Z"%s}}
    """
        .formatted(
            UUID.randomUUID(),
            accepted ? "ACCEPTED" : "REJECTED",
            project,
            contract,
            project,
            action,
            action,
            accepted ? "" : ",\"reason\":\"Declined\"");
  }

  private ResultActions issuerPdf(UUID project, UUID contract, int version, UUID scope)
      throws Exception {
    return mvc.perform(
        get(
                "/api/v1/internal/issuer/projects/{projectId}/contracts/{contractId}/pdf",
                project,
                contract)
            .param("version", String.valueOf(version))
            .header("X-Issuer-Project-Id", scope)
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + TOKEN));
  }

  private String proposal(int version, UUID document) {
    return "{\"termsVersion\":%d,\"contractDocumentId\":\"%s\"}".formatted(version, document);
  }

  private UUID contractId(UUID application, int version) {
    return jdbc.queryForObject(
        "SELECT id FROM broker.investment_contracts WHERE application_id=? AND version=?",
        UUID.class,
        application,
        version);
  }

  private UUID document(UUID application) {
    var id = UUID.randomUUID();
    jdbc.update(
        "INSERT INTO broker.investment_contract_documents (id, application_id, object_ref) VALUES (?,?,?)",
        id,
        application,
        "investment-contracts/" + id + ".pdf");
    return id;
  }

  private void approvedReview(UUID project, UUID review, UUID company) {
    jdbc.update(
        """
        INSERT INTO broker.project_reviews(id, external_project_id, company_id, status)
        VALUES (?,?,?,'APPROVED')
        """,
        review,
        project,
        company);
  }

  private String staff() {
    Long id =
        jdbc.queryForObject(
            "INSERT INTO broker.users(login_id,role,status) VALUES ('issuance-application-test','STAFF','ACTIVE') RETURNING id",
            Long.class);
    return "Bearer " + tokens.issue(id, "STAFF").value();
  }

  private ResultActions receive(String body) throws Exception {
    return mvc.perform(
        post(EVENTS)
            .contentType(MediaType.APPLICATION_JSON)
            .content(body)
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + TOKEN));
  }

  private ResultActions decide(UUID id, String auth, String key, String body) throws Exception {
    return submit(APPLICATIONS + "/" + id + "/decisions", auth, key, body);
  }

  private ResultActions submit(String path, String auth, String key, String body) throws Exception {
    return mvc.perform(
        post(path)
            .contentType(MediaType.APPLICATION_JSON)
            .content(body)
            .header(HttpHeaders.AUTHORIZATION, auth)
            .header("Idempotency-Key", key));
  }

  private static String event(
      UUID event, UUID application, UUID review, UUID project, UUID company) {
    return """
    {"eventId":"%s","eventType":"ISSUANCE_APPLICATION_SUBMITTED","aggregateId":"%s",
    "occurredAt":"2026-12-05T00:00:00Z","payload":{"applicationId":"%s","reviewId":"%s",
    "projectId":"%s","companyId":"%s","desiredQuantity":"250","desiredUnitPrice":"10000"}}
    """
        .formatted(event, project, application, review, project, company);
  }

  private static String preferredEvent(
      UUID eventId, UUID application, UUID review, UUID project, UUID company) {
    return event(eventId, application, review, project, company)
        .replace(
            "\"desiredUnitPrice\":\"10000\"",
            """
            "desiredUnitPrice":"10000","desiredOpensAt":"2027-01-11T00:00:00Z",
            "desiredClosesAt":"2027-01-20T00:00:00Z","desiredMinSuccessRateBps":10000,
            "applicationReason":"초도 생산 자금"
            """);
  }
}
