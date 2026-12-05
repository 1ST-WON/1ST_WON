package com.woncoin.broker.issuanceapplication;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.common.security.JwtTokenProvider;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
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
            .formatted(UUID.randomUUID());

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
}
