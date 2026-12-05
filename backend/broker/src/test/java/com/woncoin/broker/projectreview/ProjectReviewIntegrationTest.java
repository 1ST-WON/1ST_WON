package com.woncoin.broker.projectreview;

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

@TestPropertySource(
    properties = "ISSUER_BROKER_SERVICE_TOKEN=" + ProjectReviewIntegrationTest.TOKEN)
class ProjectReviewIntegrationTest extends IntegrationTestSupport {
  static final String TOKEN = "test-issuer-project-review-integration";
  private static final String EVENTS = "/api/v1/internal/issuer/events";
  private static final String REVIEWS = "/api/v1/project-reviews";

  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate jdbc;
  @Autowired JwtTokenProvider tokens;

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
        .andExpect(jsonPath("$.status").value("RECEIVED"));
    mvc.perform(get(REVIEWS).param("status", "RECEIVED").header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[?(@.reviewId == '%s')]".formatted(review)).isNotEmpty());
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
