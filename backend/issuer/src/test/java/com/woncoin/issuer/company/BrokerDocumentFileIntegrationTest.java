package com.woncoin.issuer.company;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.issuer.global.storage.TestDocuments;
import com.woncoin.issuer.global.support.StorageIntegrationTestSupport;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import software.amazon.awssdk.core.sync.RequestBody;

class BrokerDocumentFileIntegrationTest extends StorageIntegrationTestSupport {

  private static final String COMPANY_FILE =
      "/api/v1/internal/broker/companies/{companyId}/documents/{documentId}/file";
  private static final String PROJECT_FILE =
      "/api/v1/internal/broker/projects/{projectId}/documents/{documentId}/file";

  @Autowired private MockMvc mockMvc;

  @Test
  void 기업_서류를_저장된_바이트와_형식으로_내려주고_저장소_키와_파일명은_싣지_않는다() throws Exception {
    // given
    byte[] content = TestDocuments.pdf(2048);
    UUID company = createCompany("1234567890");
    UUID document = createCompanyDocument(company, "BUSINESS_REGISTRATION", 2, "pdf", content);

    // when
    ResultActions result = fetch(COMPANY_FILE, company, document, token());

    // then
    result
        .andExpect(status().isOk())
        .andExpect(header().string(HttpHeaders.CONTENT_TYPE, "application/pdf"))
        .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"));
    String disposition =
        result.andReturn().getResponse().getHeader(HttpHeaders.CONTENT_DISPOSITION);
    assertThat(disposition)
        .contains("BUSINESS_REGISTRATION-v2.pdf")
        .doesNotContain("company-documents");
    assertThat(result.andReturn().getResponse().getContentAsByteArray()).isEqualTo(content);
  }

  @Test
  void 사업_서류를_PNG_형식으로_내려준다() throws Exception {
    // given
    byte[] content = TestDocuments.png(1024);
    UUID project = createProject(createCompany("1234567890"));
    UUID document = createProjectDocument(project, "BUSINESS_PLAN", 0, "png", content);

    // when
    ResultActions result = fetch(PROJECT_FILE, project, document, token());

    // then
    result
        .andExpect(status().isOk())
        .andExpect(header().string(HttpHeaders.CONTENT_TYPE, "image/png"));
    assertThat(result.andReturn().getResponse().getContentAsByteArray()).isEqualTo(content);
  }

  @Test
  void 다른_기업이나_다른_사업의_서류는_404다() throws Exception {
    // given
    UUID company = createCompany("1234567890");
    UUID otherCompany = createCompany("2234567890");
    UUID document = createCompanyDocument(company, "OTHER", 0, "pdf", TestDocuments.pdf(64));
    UUID project = createProject(company);
    UUID otherProject = createProject(otherCompany);
    UUID projectDocument =
        createProjectDocument(project, "BUSINESS_PLAN", 0, "pdf", TestDocuments.pdf(64));

    // when
    ResultActions companyResult = fetch(COMPANY_FILE, otherCompany, document, token());
    ResultActions projectResult = fetch(PROJECT_FILE, otherProject, projectDocument, token());
    ResultActions missing = fetch(COMPANY_FILE, company, UUID.randomUUID(), token());

    // then
    expectProblem(companyResult, 404, "COMMON-004");
    expectProblem(projectResult, 404, "COMMON-004");
    expectProblem(missing, 404, "COMMON-004");
  }

  @Test
  void 토큰이_없거나_틀리면_401이다() throws Exception {
    // given
    UUID company = createCompany("1234567890");
    UUID document = createCompanyDocument(company, "OTHER", 0, "pdf", TestDocuments.pdf(64));

    // when
    ResultActions anonymous = mockMvc.perform(get(COMPANY_FILE, company, document));
    ResultActions wrong = fetch(COMPANY_FILE, company, document, "Bearer wrong-token");

    // then
    anonymous.andExpect(status().isUnauthorized());
    wrong.andExpect(status().isUnauthorized());
  }

  @Test
  void UUID가_아닌_경로면_400이다() throws Exception {
    // given
    String token = token();

    // when
    ResultActions company =
        mockMvc.perform(
            get(COMPANY_FILE, "not-a-uuid", UUID.randomUUID())
                .header(HttpHeaders.AUTHORIZATION, token));
    ResultActions project =
        mockMvc.perform(
            get(PROJECT_FILE, UUID.randomUUID(), "not-a-uuid")
                .header(HttpHeaders.AUTHORIZATION, token));

    // then
    expectProblem(company, 400, "COMMON-001");
    expectProblem(project, 400, "COMMON-001");
  }

  private ResultActions fetch(String path, UUID owner, UUID document, String token)
      throws Exception {
    return mockMvc.perform(get(path, owner, document).header(HttpHeaders.AUTHORIZATION, token));
  }

  private static String token() {
    return "Bearer " + BROKER_EVENT_TOKEN;
  }

  private static UUID createCompany(String businessNumber) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.companies (business_number, name, status) VALUES (?, '원코인',"
            + " 'APPROVED') RETURNING id",
        UUID.class,
        businessNumber);
  }

  private static UUID createProject(UUID company) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.projects (company_id, name, summary, funding_purpose, business_cost,"
            + " status) VALUES (?, 'A', '요약', '목적', 1, 'DRAFT') RETURNING id",
        UUID.class,
        company);
  }

  private UUID createCompanyDocument(
      UUID company, String type, int version, String extension, byte[] content) {
    String key = "company-documents/" + UUID.randomUUID() + "." + extension;
    put(key, content);
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.company_documents (company_id, document_type, version, object_ref,"
            + " checksum, uploaded_at, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id",
        UUID.class,
        company,
        type,
        version,
        key,
        TestDocuments.sha256(content),
        Timestamp.from(Instant.now()),
        uploader());
  }

  private UUID createProjectDocument(
      UUID project, String type, int version, String extension, byte[] content) {
    String key = "project-documents/" + UUID.randomUUID() + "." + extension;
    put(key, content);
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.project_documents (project_id, document_type, version, object_ref,"
            + " checksum, uploaded_at, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id",
        UUID.class,
        project,
        type,
        version,
        key,
        TestDocuments.sha256(content),
        Timestamp.from(Instant.now()),
        uploader());
  }

  private static long uploader() {
    Long existing =
        ADMIN_JDBC.query(
            "SELECT id FROM issuer.users LIMIT 1", rs -> rs.next() ? rs.getLong(1) : null);
    return existing != null
        ? existing
        : ADMIN_JDBC.queryForObject(
            "INSERT INTO issuer.users (login_id, role, status) VALUES ('uploader', 'USER',"
                + " 'ACTIVE') RETURNING id",
            Long.class);
  }

  private static void put(String key, byte[] content) {
    STORAGE_ADMIN.putObject(
        request -> request.bucket(BUCKET).key(key), RequestBody.fromBytes(content));
  }
}
