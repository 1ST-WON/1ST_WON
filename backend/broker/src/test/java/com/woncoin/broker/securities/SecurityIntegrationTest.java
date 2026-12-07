package com.woncoin.broker.securities;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.common.security.JwtTokenProvider;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.ObjectMapper;

class SecurityIntegrationTest extends IntegrationTestSupport {

  private static final String PATH = "/api/v1/securities";

  @Autowired private MockMvc mvc;
  @Autowired private JdbcTemplate jdbc;
  @Autowired private JwtTokenProvider tokens;
  @Autowired private ObjectMapper mapper;

  private long staffId;
  private String authorization;

  @BeforeEach
  void prepareStaff() {
    staffId =
        jdbc.queryForObject(
            """
            INSERT INTO broker.users (login_id, role, status)
            VALUES ('securities-test', 'STAFF', 'ACTIVE') RETURNING id
            """,
            Long.class);
    authorization = "Bearer " + tokens.issue(staffId, "STAFF").value();
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "FILING_APPROVED",
        "PUBLISHED",
        "OPEN",
        "CLOSED",
        "ALLOCATED",
        "PAYMENT_CONFIRMED"
      })
  void 승인_공모에서_준비_상태로_생성하고_상세에서_확인한다(String offeringStatus) throws Exception {
    // given
    UUID offering = offering(offeringStatus);
    String code = "SEC-" + offeringStatus;
    String publication = "/api/v1/offerings/" + offering + "/publications";
    mvc.perform(
            get(publication)
                .param("includeSettlement", "true")
                .header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.settlement._links.createSecurity.href").value(PATH));
    // when
    var created =
        create("allowed-" + offeringStatus, body(offering, code))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.lifecycleStatus").value("PREPARING"))
            .andExpect(jsonPath("$.version").value(0))
            .andReturn()
            .getResponse();
    String id = mapper.readTree(created.getContentAsString()).path("securityId").stringValue();
    var detail = mvc.perform(get(PATH + "/" + id).header(HttpHeaders.AUTHORIZATION, authorization));
    // then
    detail
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.securityId").value(id))
        .andExpect(jsonPath("$.securityCode").value(code))
        .andExpect(jsonPath("$.name").value("WattON"))
        .andExpect(jsonPath("$.lifecycleStatus").value("PREPARING"))
        .andExpect(jsonPath("$.tradingStatus").value("NOT_OPEN"))
        .andExpect(jsonPath("$.version").value(0))
        .andExpect(
            jsonPath("$._links.registerChain").value(PATH + "/" + id + "/chain-registrations"));
    mvc.perform(
            get(publication)
                .param("includeSettlement", "true")
                .header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.settlement.securityId").value(id))
        .andExpect(jsonPath("$.settlement._links.createSecurity").doesNotExist());
    assertThat(
            jdbc.queryForObject(
                "SELECT fee_rate_bps FROM broker.securities WHERE offering_id = ?",
                Integer.class,
                offering))
        .isEqualTo(20);
    assertThat(
            jdbc.queryForObject(
                """
                SELECT count(*) FROM broker.initial_issuances WHERE security_id = ?
                """,
                Long.class,
                UUID.fromString(id)))
        .isZero();
  }

  @ParameterizedTest
  @ValueSource(strings = {"DRAFT", "FILING_PENDING", "CANCELLED", "COMPLETED"})
  void 미승인과_취소와_완료_공모에서는_종목_생성을_거절한다(String offeringStatus) throws Exception {
    // given
    UUID offering = offering(offeringStatus);
    // when
    var result = create("blocked-" + offeringStatus, body(offering, "SEC-BLOCKED"));
    // then
    result
        .andExpect(status().isUnprocessableContent())
        .andExpect(jsonPath("$.code").value("COMMON-007"));
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.securities WHERE offering_id = ?",
                Long.class,
                offering))
        .isZero();
  }

  @Test
  void 같은_요청이_동시에_들어와도_한_종목만_생성하고_같은_응답을_돌려준다() throws Exception {
    // given
    UUID offering = offering("FILING_APPROVED");
    String body = body(offering, "SEC-ONCE");
    var start = new CountDownLatch(1);
    // when
    try (var pool = Executors.newFixedThreadPool(2)) {
      var first =
          pool.submit(() -> {
            start.await();
            return create("simultaneous", body)
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();
          });
      var second =
          pool.submit(() -> {
            start.await();
            return create("simultaneous", body)
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString();
          });
      start.countDown();
      // then
      var original = mapper.readTree(first.get(10, TimeUnit.SECONDS));
      assertThat(mapper.readTree(second.get(10, TimeUnit.SECONDS))).isEqualTo(original);
      assertThat(
              jdbc.queryForObject(
                  "SELECT count(*) FROM broker.securities WHERE offering_id = ?",
                  Long.class,
                  offering))
          .isEqualTo(1);
      var replay =
          create("simultaneous", body)
              .andExpect(status().isCreated())
              .andReturn()
              .getResponse()
              .getContentAsString();
      assertThat(mapper.readTree(replay)).isEqualTo(original);
    }
  }

  @Test
  void 멱등_키와_공모와_종목_코드_충돌을_차단한다() throws Exception {
    // given
    UUID offering = offering("FILING_APPROVED");
    UUID another = offering("PUBLISHED");
    create("original", body(offering, "SEC-UNIQUE")).andExpect(status().isCreated());
    // when
    var sameKey = create("original", body(offering, "SEC-CHANGED"));
    var sameOffering = create("same-offering", body(offering, "SEC-DIFFERENT"));
    var sameCode = create("same-code", body(another, "SEC-UNIQUE"));
    // then
    sameKey.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("COMMON-006"));
    sameOffering.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("COMMON-005"));
    sameCode.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("COMMON-005"));
  }

  @Test
  void 목록의_상태_필터와_종목_코드_순서와_페이지를_적용한다() throws Exception {
    // given
    seedSecurity("SEC-Z-FILTER", "EXTINGUISHED");
    seedSecurity("SEC-A-FILTER", "EXTINGUISHED");
    seedSecurity("SEC-B-EXCLUDED", "CLOSING");
    // when
    var first =
        mvc.perform(
            get(PATH)
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .param("lifecycleStatus", "EXTINGUISHED")
                .param("size", "1"));
    var second =
        mvc.perform(
            get(PATH)
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .param("lifecycleStatus", "EXTINGUISHED")
                .param("size", "1")
                .param("page", "1"));
    var empty =
        mvc.perform(
            get(PATH)
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .param("lifecycleStatus", "REDEEMING"));
    // then
    first
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].securityCode").value("SEC-A-FILTER"))
        .andExpect(jsonPath("$.page").value(0))
        .andExpect(jsonPath("$.totalCount").value(2));
    second
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].securityCode").value("SEC-Z-FILTER"))
        .andExpect(jsonPath("$.page").value(1))
        .andExpect(jsonPath("$.size").value(1));
    empty
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items").isEmpty())
        .andExpect(jsonPath("$.size").value(20))
        .andExpect(jsonPath("$.totalCount").value(0));
  }

  @Test
  void 요청_형식과_멱등_키와_존재하지_않는_리소스를_검증한다() throws Exception {
    // given
    String payload = body(UUID.randomUUID(), "SEC-MISSING");
    // when
    var missingKey =
        mvc.perform(
            post(PATH)
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .contentType(MediaType.APPLICATION_JSON)
                .content(payload));
    var noName = create("missing-name", payload.replace(",\"name\":\"WattON\"", ""));
    var missingOffering = create("missing-offering", payload);
    var badId =
        mvc.perform(get(PATH + "/not-a-uuid").header(HttpHeaders.AUTHORIZATION, authorization));
    var missingSecurity =
        mvc.perform(
            get(PATH + "/" + UUID.randomUUID()).header(HttpHeaders.AUTHORIZATION, authorization));
    var badSize =
        mvc.perform(
            get(PATH).header(HttpHeaders.AUTHORIZATION, authorization).param("size", "101"));
    // then
    missingKey.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("COMMON-001"));
    noName.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("COMMON-001"));
    missingOffering
        .andExpect(status().isNotFound())
        .andExpect(jsonPath("$.code").value("COMMON-004"));
    badId.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("COMMON-001"));
    missingSecurity
        .andExpect(status().isNotFound())
        .andExpect(jsonPath("$.code").value("COMMON-004"));
    badSize.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("COMMON-001"));
  }

  @Test
  void 세_경로는_인증된_활성_직원만_호출할_수_있다() throws Exception {
    // given
    UUID id = UUID.randomUUID();
    String payload = body(id, "SEC-FORBIDDEN");
    // when
    var anonymousCreate =
        mvc.perform(post(PATH).contentType(MediaType.APPLICATION_JSON).content(payload));
    var anonymousList = mvc.perform(get(PATH));
    var anonymousDetail = mvc.perform(get(PATH + "/" + id));
    jdbc.update("UPDATE broker.users SET status = 'INACTIVE' WHERE id = ?", staffId);
    var inactiveCreate = create("forbidden", payload);
    var inactiveList = mvc.perform(get(PATH).header(HttpHeaders.AUTHORIZATION, authorization));
    var inactiveDetail =
        mvc.perform(get(PATH + "/" + id).header(HttpHeaders.AUTHORIZATION, authorization));
    // then
    anonymousCreate.andExpect(status().isUnauthorized());
    anonymousList.andExpect(status().isUnauthorized());
    anonymousDetail.andExpect(status().isUnauthorized());
    inactiveCreate.andExpect(status().isForbidden());
    inactiveList.andExpect(status().isForbidden());
    inactiveDetail.andExpect(status().isForbidden());
  }

  private UUID offering(String status) {
    return jdbc.queryForObject(
        """
        WITH review AS (
          INSERT INTO broker.project_reviews (external_project_id) VALUES (gen_random_uuid()) RETURNING id
        ), application AS (
          INSERT INTO broker.issuance_applications (review_id, desired_quantity, desired_unit_price)
          SELECT id, 10000, 10000 FROM review RETURNING id
        )
        INSERT INTO broker.offerings (application_id, target_quantity, unit_price, subscription_limit,
                                      margin_rate_bps, status, title, disclosure_version)
        SELECT id, 10000, 10000, 3000, 10000, ?, 'WattON', 0 FROM application RETURNING id
        """,
        UUID.class,
        status);
  }

  private void seedSecurity(String code, String lifecycleStatus) {
    jdbc.update(
        """
        INSERT INTO broker.securities (offering_id, security_code, name, fee_rate_bps, lifecycle_status)
        VALUES (?, ?, 'WattON', 20, ?)
        """,
        offering("COMPLETED"),
        code,
        lifecycleStatus);
  }

  private ResultActions create(String key, String body) throws Exception {
    return mvc.perform(
        post(PATH)
            .header(HttpHeaders.AUTHORIZATION, authorization)
            .header("Idempotency-Key", key)
            .contentType(MediaType.APPLICATION_JSON)
            .content(body));
  }

  private String body(UUID offering, String code) {
    return "{\"offeringId\":\"%s\",\"securityCode\":\"%s\",\"name\":\"WattON\"}"
        .formatted(offering, code);
  }
}
