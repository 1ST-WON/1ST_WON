package com.woncoin.issuer.project;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.issuer.global.support.IntegrationTestSupport;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

class ProjectDocumentQueryIntegrationTest extends IntegrationTestSupport {

  private static final Instant BASE_TIME = Instant.parse("2026-12-01T00:00:00Z");

  @Autowired private MockMvc mockMvc;
  @Autowired private JwtTokenProvider jwtTokenProvider;

  @Test
  void 멤버는_사업의_서류를_모든_버전까지_최신_순으로_받고_저장소_참조는_받지_않는다() throws Exception {
    // given
    long me = createUser("ceo01");
    UUID project = createProject(createCompany(me));
    UUID oldPlan = createDocument(project, me, "BUSINESS_PLAN", 0, 0);
    UUID cost = createDocument(project, me, "COST_ESTIMATE", 0, 60);
    UUID newPlan = createDocument(project, me, "BUSINESS_PLAN", 1, 120);

    // when
    ResultActions result = list(me, project);

    // then
    result.andExpect(status().isOk());
    String body = result.andReturn().getResponse().getContentAsString();
    assertThat(JsonPath.<List<String>>read(body, "$.items[*].documentId"))
        .containsExactly(newPlan.toString(), cost.toString(), oldPlan.toString());
    assertThat(JsonPath.<Map<String, Object>>read(body, "$.items[0]"))
        .containsOnlyKeys("documentId", "documentType", "version", "uploadedAt")
        .containsEntry("documentType", "BUSINESS_PLAN")
        .containsEntry("version", 1)
        .containsEntry("uploadedAt", "2026-12-01T00:02:00Z");
  }

  @Test
  void 다른_기업의_사업과_없는_사업은_같은_404_COMMON_004다() throws Exception {
    // given
    long me = createUser("ceo01");
    long other = createUser("ceo02");
    UUID foreign = createProject(createCompany(other));
    createDocument(foreign, other, "BUSINESS_PLAN", 0, 0);

    // when
    ResultActions notMember = list(me, foreign);
    ResultActions missing = list(me, UUID.randomUUID());

    // then
    expectProblem(notMember, 404, "COMMON-004");
    expectProblem(missing, 404, "COMMON-004");
  }

  private ResultActions list(long userId, UUID project) throws Exception {
    return mockMvc.perform(
        get("/api/v1/projects/" + project + "/documents")
            .header(
                HttpHeaders.AUTHORIZATION,
                "Bearer " + jwtTokenProvider.issue(userId, "USER").value()));
  }

  private static long createUser(String loginId) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.users (login_id, role, status) VALUES (?, 'USER', 'ACTIVE') RETURNING id",
        Long.class,
        loginId);
  }

  private static UUID createCompany(long ownerId) {
    UUID company =
        ADMIN_JDBC.queryForObject(
            "INSERT INTO issuer.companies (business_number, name, status)"
                + " VALUES (lpad((floor(random() * 1e10))::bigint::text, 10, '0'), '원코인', 'APPROVED')"
                + " RETURNING id",
            UUID.class);
    ADMIN_JDBC.update(
        "INSERT INTO issuer.company_members (company_id, user_id, role) VALUES (?, ?, 'OWNER')",
        company,
        ownerId);
    return company;
  }

  private static UUID createProject(UUID company) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.projects"
            + " (company_id, name, summary, funding_purpose, business_cost, status)"
            + " VALUES (?, 'A', '요약', '목적', 1, 'DRAFT') RETURNING id",
        UUID.class,
        company);
  }

  private static UUID createDocument(
      UUID project, long uploader, String type, int version, long secondsAfterBase) {
    UUID id = UUID.randomUUID();
    ADMIN_JDBC.update(
        "INSERT INTO issuer.project_documents"
            + " (id, project_id, document_type, version, object_ref, checksum, uploaded_at,"
            + " uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        id,
        project,
        type,
        version,
        "project-documents/" + id + ".pdf",
        "a".repeat(64),
        Timestamp.from(BASE_TIME.plusSeconds(secondsAfterBase)),
        uploader);
    return id;
  }
}
