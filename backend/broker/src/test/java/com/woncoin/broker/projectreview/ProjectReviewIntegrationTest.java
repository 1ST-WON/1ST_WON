package com.woncoin.broker.projectreview;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.global.client.IssuerCompanyClient;
import com.woncoin.broker.global.client.IssuerCompanyClient.Project;
import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.broker.projectreview.dto.ProjectReviews.DocumentType;
import com.woncoin.broker.projectreview.repository.ProjectReviewRepository;
import com.woncoin.broker.projectreview.service.ProjectRiskModel;
import com.woncoin.broker.projectreview.service.ProjectRiskModel.Assessment;
import com.woncoin.broker.projectreview.service.ProjectRiskModel.Material;
import com.woncoin.common.security.JwtTokenProvider;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@TestPropertySource(
    properties = "ISSUER_BROKER_SERVICE_TOKEN=" + ProjectReviewIntegrationTest.TOKEN)
class ProjectReviewIntegrationTest extends IntegrationTestSupport {
  static final String TOKEN = "test-issuer-project-review-integration";
  private static final String EVENTS = "/api/v1/internal/issuer/events";
  private static final String REVIEWS = "/api/v1/project-reviews";

  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate jdbc;
  @Autowired JwtTokenProvider tokens;
  @Autowired ProjectReviewRepository reviews;
  @MockitoBean IssuerCompanyClient issuer;
  @MockitoBean ProjectRiskModel riskModel;

  @Test
  void 진단은_심사_상태와_이력을_바꾸지_않는다() throws Exception {
    // given
    UUID review = UUID.randomUUID();
    UUID project = UUID.randomUUID();
    String auth = staff();
    var material =
        new Material(
            "신제품 출시\n[개인정보 생략]\n[개인정보 생략]",
            "외주 생산",
            "400000000",
            List.of(DocumentType.BUSINESS_PLAN));
    given(issuer.getProject(project))
        .willReturn(
            new Project(
                project,
                UUID.randomUUID(),
                "사업명",
                "신제품 출시\n담당자: 테스트\n010-0000-0000",
                material.fundingPurpose(),
                material.businessCost()));
    given(riskModel.assess(material))
        .willReturn(
            new Assessment(true, 40, 60, 96, List.of("외주 견적이 확인되지 않습니다."), List.of("견적 확인")),
            new Assessment(false, null, null, null, List.of(), List.of("납품 계획 확인")),
            new Assessment(true, 40, 101, 96, List.of("범위 오류"), List.of()));
    receive(event(UUID.randomUUID(), review, project, UUID.randomUUID()))
        .andExpect(status().isOk());

    // when
    String path = REVIEWS + "/{id}/risk-diagnosis";
    mvc.perform(post(path, review).header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.riskPercent").value(65))
        .andExpect(jsonPath("$.reasons[0]").value("외주 견적이 확인되지 않습니다."));
    mvc.perform(post(path, review).header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.riskPercent").value(nullValue()))
        .andExpect(jsonPath("$.followUps[0]").value("납품 계획 확인"));
    mvc.perform(post(path, review).header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isServiceUnavailable());

    // then
    mvc.perform(get(REVIEWS + "/{id}", review).header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("RECEIVED"))
        .andExpect(jsonPath("$.history.length()").value(0))
        .andExpect(jsonPath("$._links.decide").exists());
  }

  @Test
  void 활성_직원이_아니면_모델을_호출하지_않는다() throws Exception {
    // given
    UUID review = UUID.randomUUID();
    String auth = staff();
    jdbc.update("UPDATE broker.users SET status='INACTIVE' WHERE login_id='review-test'");
    receive(event(UUID.randomUUID(), review, UUID.randomUUID(), UUID.randomUUID()))
        .andExpect(status().isOk());

    // when
    mvc.perform(post(REVIEWS + "/{id}/risk-diagnosis", review))
        .andExpect(status().isUnauthorized());
    mvc.perform(
            post(REVIEWS + "/{id}/risk-diagnosis", review).header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isForbidden());

    // then
    then(issuer).shouldHaveNoInteractions();
    then(riskModel).shouldHaveNoInteractions();
  }

  @ParameterizedTest
  @ValueSource(strings = {"APPROVED", "REJECTED"})
  void 심사를_확정하면_결정과_결과_이벤트를_한_번만_남긴다(String decision) throws Exception {
    // given
    UUID review = UUID.randomUUID();
    UUID project = UUID.randomUUID();
    String auth = staff();
    String path = REVIEWS + "/" + review + "/decisions";
    String reason = "제출 서류 검토 결과";
    String input =
        "REJECTED".equals(decision)
            ? "{\"decision\":\"REJECTED\",\"reason\":\"" + reason + "\"}"
            : "{\"decision\":\"APPROVED\"}";
    receive(event(UUID.randomUUID(), review, project, UUID.randomUUID()))
        .andExpect(status().isOk());

    // when
    mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content(input))
        .andExpect(status().isUnauthorized());
    mvc.perform(
            post(path)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"decision\":\"REJECTED\"}")
                .header(HttpHeaders.AUTHORIZATION, auth)
                .header("Idempotency-Key", "invalid-decision"))
        .andExpect(status().isBadRequest());
    for (int i = 0; i < 2; i++) {
      mvc.perform(
              post(path)
                  .contentType(MediaType.APPLICATION_JSON)
                  .content(input)
                  .header(HttpHeaders.AUTHORIZATION, auth)
                  .header("Idempotency-Key", "final-decision"))
          .andExpect(status().isAccepted())
          .andExpect(jsonPath("$.status").value("RECEIVED"));
    }
    mvc.perform(
            post(path)
                .contentType(MediaType.APPLICATION_JSON)
                .content(input)
                .header(HttpHeaders.AUTHORIZATION, auth)
                .header("Idempotency-Key", "new-decision"))
        .andExpect(status().isUnprocessableContent());

    // then
    mvc.perform(get(REVIEWS + "/{id}", review).header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("RECEIVED"))
        .andExpect(jsonPath("$.history.length()").value(1))
        .andExpect(
            jsonPath("$.history[0].action")
                .value(decision.equals("APPROVED") ? "APPROVE" : "REJECT"))
        .andExpect(jsonPath("$._links").doesNotHaveJsonPath());
    assertThat(reviewStatus(review)).isEqualTo("RECEIVED");
    reviews.applyPending(review, 1);
    assertThat(reviewStatus(review)).isEqualTo(decision);
    mvc.perform(get(REVIEWS + "/{id}", review).header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$._links").doesNotHaveJsonPath());
    var issuerRead =
        mvc.perform(
                get("/api/v1/internal/issuer/projects/{id}/reviews", project)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + TOKEN)
                    .header("X-Issuer-Project-Id", project))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.items[0].status").value(decision));
    if ("REJECTED".equals(decision)) {
      issuerRead.andExpect(jsonPath("$.items[0].reason").value(reason));
    }
    assertThat(
            jdbc.queryForList(
                """
                SELECT payload->>'status' FROM broker.integration_outboxes
                WHERE event_type='PROJECT_REVIEW_STATUS_CHANGED' AND aggregate_id=? AND payload->>'sequence'='1'
                """,
                String.class,
                project.toString()))
        .containsExactly(decision);
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.review_actions WHERE review_id=?", Long.class, review))
        .isEqualTo(1);
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.valuations WHERE review_id=?", Long.class, review))
        .isZero();
  }

  @Test
  void 보완을_요청하고_같은_심사로_재접수한다() throws Exception {
    // given
    UUID review = UUID.randomUUID();
    UUID project = UUID.randomUUID();
    UUID firstDoc = UUID.randomUUID();
    UUID newDoc = UUID.randomUUID();
    String initial = event(UUID.randomUUID(), review, project, firstDoc);
    String auth = staff();
    String path = REVIEWS + "/" + review + "/supplement-requests";
    String request =
        """
        {"missingDocumentTypes":["COST_ESTIMATE"],"reason":"견적 증빙을 제출해 주세요."}
        """;
    receive(initial).andExpect(status().isOk());

    // when
    mvc.perform(post(path).contentType(MediaType.APPLICATION_JSON).content(request))
        .andExpect(status().isUnauthorized());
    for (int i = 0; i < 2; i++) {
      mvc.perform(
              post(path)
                  .contentType(MediaType.APPLICATION_JSON)
                  .content(request)
                  .header(HttpHeaders.AUTHORIZATION, auth)
                  .header("Idempotency-Key", "supplement-first"))
          .andExpect(status().isAccepted())
          .andExpect(jsonPath("$.status").value("RECEIVED"));
    }
    mvc.perform(get(REVIEWS + "/{id}", review).header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("RECEIVED"))
        .andExpect(jsonPath("$._links").doesNotHaveJsonPath());
    String supplement =
        initial
            .replace("PROJECT_REVIEW_REQUESTED", "PROJECT_REVIEW_SUPPLEMENTED")
            .replaceFirst("\"eventId\":\"[0-9a-f-]+\"", "\"eventId\":\"" + UUID.randomUUID() + "\"")
            .replace("T00:00:00Z", "T01:00:00Z")
            .replace(firstDoc.toString(), newDoc.toString())
            .replace("BUSINESS_PLAN", "COST_ESTIMATE");
    receive(supplement)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("APPLIED"));

    // then
    mvc.perform(get(REVIEWS + "/{id}", review).header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("RECEIVED"))
        .andExpect(jsonPath("$.documentRefs.length()").value(2))
        .andExpect(jsonPath("$._links.decide.href").value(REVIEWS + "/" + review + "/decisions"));
    assertThat(
            jdbc.queryForList(
                """
                SELECT (payload->>'sequence')::bigint FROM broker.integration_outboxes
                WHERE event_type='PROJECT_REVIEW_STATUS_CHANGED' AND aggregate_id=?
                """,
                Long.class,
                project.toString()))
        .containsExactly(1L);
    assertThat(
            jdbc.queryForObject(
                """
                SELECT missing_document_types->>0 FROM broker.review_actions
                WHERE review_id=? AND action_type='REQUEST_SUPPLEMENT'
                """,
                String.class,
                review))
        .isEqualTo("COST_ESTIMATE");
    mvc.perform(
            post(path)
                .contentType(MediaType.APPLICATION_JSON)
                .content(request)
                .header(HttpHeaders.AUTHORIZATION, auth)
                .header("Idempotency-Key", "supplement-second"))
        .andExpect(status().isAccepted());
    String late =
        supplement.replaceFirst(
            "\"eventId\":\"[0-9a-f-]+\"", "\"eventId\":\"" + UUID.randomUUID() + "\"");
    receive(late).andExpect(status().isOk()).andExpect(jsonPath("$.outcome").value("IGNORED"));
    assertThat(
            jdbc.queryForObject(
                "SELECT status_sequence FROM broker.project_reviews WHERE id=?",
                Long.class,
                review))
        .isEqualTo(2L);
  }

  @Test
  void 접수한_심사와_증빙을_조회해도_상태는_유지된다() throws Exception {
    // given
    UUID event = UUID.randomUUID();
    UUID review = UUID.randomUUID();
    UUID project = UUID.randomUUID();
    UUID doc = UUID.randomUUID();
    String input = event(event, review, project, doc);
    String auth = staff();

    // when
    receive(input).andExpect(status().isOk()).andExpect(jsonPath("$.outcome").value("APPLIED"));
    receive(input).andExpect(status().isOk()).andExpect(jsonPath("$.outcome").value("DUPLICATE"));
    receive(event(UUID.randomUUID(), review, project, doc))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("IGNORED"));

    // then
    mvc.perform(get(REVIEWS + "/{id}", review).header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.reviewId").value(review.toString()))
        .andExpect(jsonPath("$.projectId").value(project.toString()))
        .andExpect(jsonPath("$.documentRefs[0].documentId").value(doc.toString()))
        .andExpect(jsonPath("$.documentRefs[0].documentType").value("BUSINESS_PLAN"))
        .andExpect(jsonPath("$.status").value("RECEIVED"))
        .andExpect(jsonPath("$._links.decide.method").value("POST"))
        .andExpect(jsonPath("$._links.decide.href").value(REVIEWS + "/" + review + "/decisions"));
    mvc.perform(get(REVIEWS).param("status", "RECEIVED").header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[?(@.reviewId == '%s')]".formatted(review)).isNotEmpty())
        .andExpect(jsonPath("$.items[*]._links").isEmpty());
    mvc.perform(get(REVIEWS).param("status", "APPROVED").header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[?(@.reviewId == '%s')]".formatted(review)).isEmpty());
    assertThat(
            jdbc.queryForObject(
                "SELECT status FROM broker.project_reviews WHERE id=?", String.class, review))
        .isEqualTo("RECEIVED");
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.review_document_refs WHERE review_id=?",
                Long.class,
                review))
        .isEqualTo(1);
  }

  @Test
  void 잘못된_심사_편지와_인증_없는_조회를_거부한다() throws Exception {
    // given
    UUID event = UUID.randomUUID();
    UUID review = UUID.randomUUID();
    UUID project = UUID.randomUUID();
    String input = event(event, review, project, UUID.randomUUID());

    // when
    mvc.perform(post(EVENTS).contentType(MediaType.APPLICATION_JSON).content(input))
        .andExpect(status().isUnauthorized());
    receive(input.replace("BUSINESS_PLAN", "UNKNOWN")).andExpect(status().isBadRequest());
    mvc.perform(get(REVIEWS)).andExpect(status().isUnauthorized());
    mvc.perform(get(REVIEWS + "/{id}", review).header(HttpHeaders.AUTHORIZATION, staff()))
        .andExpect(status().isNotFound());

    // then
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.integration_inboxes WHERE event_id=?",
                Long.class,
                event))
        .isZero();
  }

  private String reviewStatus(UUID review) {
    return jdbc.queryForObject(
        "SELECT status FROM broker.project_reviews WHERE id=?", String.class, review);
  }

  private org.springframework.test.web.servlet.ResultActions receive(String body) throws Exception {
    return mvc.perform(
        post(EVENTS)
            .contentType(MediaType.APPLICATION_JSON)
            .content(body)
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + TOKEN));
  }

  private String staff() {
    Long user =
        jdbc.queryForObject(
            "INSERT INTO broker.users(login_id,role,status) VALUES ('review-test','STAFF','ACTIVE') RETURNING id",
            Long.class);
    return "Bearer " + tokens.issue(user, "STAFF").value();
  }

  private static String event(UUID event, UUID review, UUID project, UUID doc) {
    return """
    {"eventId":"%s","eventType":"PROJECT_REVIEW_REQUESTED","aggregateId":"%s",
    "occurredAt":"2026-12-05T00:00:00Z","payload":{"reviewId":"%s","projectId":"%s","companyId":"%s",
    "documents":[{"documentId":"%s","documentType":"BUSINESS_PLAN","version":0,
    "objectRef":"project-documents/%s.pdf","checksum":"%s"}]}}
    """
        .formatted(event, project, review, project, UUID.randomUUID(), doc, doc, "a".repeat(64));
  }
}
