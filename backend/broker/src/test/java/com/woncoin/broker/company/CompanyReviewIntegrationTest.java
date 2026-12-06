package com.woncoin.broker.company;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.company.dto.CompanyReviews.CompanyState;
import com.woncoin.broker.company.dto.CompanyReviews.CompanyStates;
import com.woncoin.broker.company.dto.CompanyReviews.Status;
import com.woncoin.broker.global.client.IssuerCompanyClient;
import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.common.integration.DeliveryResult;
import com.woncoin.common.integration.OutboxRelay;
import com.woncoin.common.security.JwtTokenProvider;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@TestPropertySource(
    properties = {
      "ISSUER_BROKER_SERVICE_TOKEN=" + CompanyReviewIntegrationTest.INBOUND_TOKEN,
      "BROKER_ISSUER_SERVICE_TOKEN=" + CompanyReviewIntegrationTest.OUTBOUND_TOKEN
    })
class CompanyReviewIntegrationTest extends IntegrationTestSupport {
  static final String INBOUND_TOKEN = "test-issuer-to-broker-company-events";
  static final String OUTBOUND_TOKEN = "test-broker-to-issuer-company-events";
  private static final String EVENTS = "/api/v1/internal/issuer/events";
  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate jdbc;
  @Autowired JwtTokenProvider tokens;
  @Autowired OutboxRelay relay;
  @MockitoBean IssuerCompanyClient issuer;

  @Test
  void 등록_요청의_인증과_유효성을_검사하고_중복과_이전_버전을_무시한다() throws Exception {
    // given
    UUID company = UUID.randomUUID();
    UUID event = UUID.randomUUID();
    Instant newest = Instant.parse("2026-12-04T00:00:00.123456Z");
    String input = registration(event, company, newest);

    // when
    receive(input, OUTBOUND_TOKEN).andExpect(status().isUnauthorized());
    receive(input.replace("0123456789", "123"), INBOUND_TOKEN).andExpect(status().isBadRequest());
    receive(input, INBOUND_TOKEN)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("APPLIED"));
    receive(input, INBOUND_TOKEN)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("DUPLICATE"));
    receive(registration(UUID.randomUUID(), company, newest.minusSeconds(1)), INBOUND_TOKEN)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("IGNORED"));

    // then
    assertThat(
            jdbc.queryForObject(
                    """
                    SELECT requested_at FROM broker.company_registration_requests WHERE company_id=?
                    """,
                    java.sql.Timestamp.class,
                    company)
                .toInstant())
        .isEqualTo(newest);
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.integration_inboxes WHERE source_service='issuer' AND event_id=?",
                Long.class,
                event))
        .isEqualTo(1);
  }

  @Test
  void 활성_직원은_Issuer_기업_목록을_조회한다() throws Exception {
    // given
    var company =
        new CompanyState(
            UUID.randomUUID(), Status.PENDING, Instant.parse("2026-12-04T00:00:00Z"), "시연 기업");
    given(issuer.list(Status.PENDING, 0, 20))
        .willReturn(new CompanyStates(List.of(company), 0, 20, 1));
    String auth = staff();

    // when
    var result =
        mvc.perform(
            get("/api/v1/companies")
                .param("status", "PENDING")
                .header(HttpHeaders.AUTHORIZATION, auth));

    // then
    result
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].companyId").value(company.companyId().toString()))
        .andExpect(jsonPath("$.items[0].name").value("시연 기업"))
        .andExpect(jsonPath("$.items[0].requestedAt").value(company.updatedAt().toString()));
    mvc.perform(get("/api/v1/companies")).andExpect(status().isUnauthorized());
  }

  @Test
  void 결정은_한_번만_접수되고_전달_실패_뒤_재시도한다() throws Exception {
    // given
    UUID company = UUID.randomUUID();
    Instant requested = Instant.parse("2026-12-04T00:00:00.123456Z");
    given(issuer.get(company)).willReturn(new CompanyState(company, Status.PENDING, requested));
    given(issuer.ready()).willReturn(true);
    given(issuer.send(any()))
        .willReturn(DeliveryResult.retry("HTTP_503"), DeliveryResult.delivered());
    String auth = staff();
    String url = "/api/v1/companies/" + company + "/registration-decisions";
    String body =
        """
        {"decision":"REJECTED","reason":"보완 필요","requestedAt":"2026-12-04T00:00:00.123456Z"}
        """;

    // when
    mvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content(body))
        .andExpect(status().isUnauthorized());
    mvc.perform(
            post(url)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body)
                .header(HttpHeaders.AUTHORIZATION, auth)
                .header("Idempotency-Key", "same-key"))
        .andExpect(status().isUnprocessableContent());
    receive(registration(UUID.randomUUID(), company, requested), INBOUND_TOKEN)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("APPLIED"));
    mvc.perform(
            post(url)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body.replace("보완 필요", " "))
                .header(HttpHeaders.AUTHORIZATION, auth)
                .header("Idempotency-Key", "invalid"))
        .andExpect(status().isBadRequest());
    for (String key : List.of("same-key", "same-key")) {
      mvc.perform(
              post(url)
                  .contentType(MediaType.APPLICATION_JSON)
                  .content(body)
                  .header(HttpHeaders.AUTHORIZATION, auth)
                  .header("Idempotency-Key", key))
          .andExpect(status().isAccepted())
          .andExpect(jsonPath("$.decision").value("REJECTED"));
    }
    mvc.perform(
            post(url)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body)
                .header(HttpHeaders.AUTHORIZATION, auth)
                .header("Idempotency-Key", "another-key"))
        .andExpect(status().isUnprocessableContent());
    mvc.perform(
            post(url)
                .contentType(MediaType.APPLICATION_JSON)
                .content(body.replace("보완 필요", "다른 사유"))
                .header(HttpHeaders.AUTHORIZATION, auth)
                .header("Idempotency-Key", "same-key"))
        .andExpect(status().isConflict());
    relay.deliverDue();

    // then
    mvc.perform(get("/api/v1/companies/{id}", company)).andExpect(status().isUnauthorized());
    mvc.perform(get("/api/v1/companies/{id}", company).header(HttpHeaders.AUTHORIZATION, auth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.history.length()").value(1))
        .andExpect(jsonPath("$.history[0].decision").value("REJECTED"))
        .andExpect(jsonPath("$.history[0].reason").value("보완 필요"));
    assertThat(
            jdbc.queryForObject(
                "SELECT payload ->> 'requestedAt' FROM broker.integration_outboxes WHERE aggregate_id=?",
                String.class,
                company.toString()))
        .isEqualTo(requested.toString());
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.company_registration_decisions WHERE company_id=?",
                Long.class,
                company))
        .isEqualTo(1);
    assertThat(
            jdbc.queryForObject(
                "SELECT attempt_count FROM broker.integration_outboxes WHERE aggregate_id=?",
                Integer.class,
                company.toString()))
        .isEqualTo(1);
    jdbc.update(
        "UPDATE broker.integration_outboxes SET next_attempt_at=now() WHERE aggregate_id=?",
        company.toString());
    relay.deliverDue();
    assertThat(
            jdbc.queryForObject(
                "SELECT status FROM broker.integration_outboxes WHERE aggregate_id=?",
                String.class,
                company.toString()))
        .isEqualTo("DELIVERED");
  }

  private String staff() {
    Long staff =
        jdbc.queryForObject(
            "INSERT INTO broker.users(login_id,role,status) VALUES ('company-review','STAFF','ACTIVE') RETURNING id",
            Long.class);
    return "Bearer " + tokens.issue(staff, "STAFF").value();
  }

  private org.springframework.test.web.servlet.ResultActions receive(String body, String token)
      throws Exception {
    return mvc.perform(
        post(EVENTS)
            .contentType(MediaType.APPLICATION_JSON)
            .content(body)
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + token));
  }

  private static String registration(UUID event, UUID company, Instant requestedAt) {
    return """
    {"eventId":"%s","eventType":"COMPANY_REGISTRATION_REQUESTED","aggregateId":"%s",
     "occurredAt":"%s","payload":{"companyId":"%s","name":"기업","businessNumber":"0123456789","requestedAt":"%s"}}
    """
        .formatted(event, company, requestedAt, company, requestedAt);
  }
}
