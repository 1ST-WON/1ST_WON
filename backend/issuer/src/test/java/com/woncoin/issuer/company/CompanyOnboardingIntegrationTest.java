package com.woncoin.issuer.company;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.issuer.global.support.IntegrationTestSupport;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

@ExtendWith(OutputCaptureExtension.class)
class CompanyOnboardingIntegrationTest extends IntegrationTestSupport {

  private static final String PHONE = "010-9876-5432";
  private static final String BODY =
      "{\"businessNumber\":\"1234567890\",\"name\":\"원코인\",\"representativeName\":\"홍길동\","
          + "\"managerName\":\"김담당\",\"managerPhone\":\""
          + PHONE
          + "\"}";
  private static final String BROKER_DETAIL = "/api/v1/internal/broker/company-registrations/{id}";

  @Autowired private MockMvc mockMvc;
  @Autowired private JwtTokenProvider jwtTokenProvider;

  @Test
  void 등록하면_대표자_담당자_연락처와_요청_시각이_저장되고_Broker_상세에_나온다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");

    // when
    ResultActions created = register(userId, "key-1", BODY);

    // then
    created.andExpect(status().isCreated());
    String companyId =
        JsonPath.read(created.andReturn().getResponse().getContentAsString(), "$.companyId");
    Map<String, Object> row =
        ADMIN_JDBC.queryForMap(
            "SELECT representative_name, manager_name, manager_phone, registration_requested_at,"
                + " status_changed_at FROM issuer.companies WHERE id = ?::uuid",
            companyId);
    assertThat(row)
        .containsEntry("representative_name", "홍길동")
        .containsEntry("manager_name", "김담당")
        .containsEntry("manager_phone", PHONE);
    assertThat(row.get("registration_requested_at")).isEqualTo(row.get("status_changed_at"));
    brokerDetail(companyId)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.representativeName").value("홍길동"))
        .andExpect(jsonPath("$.managerName").value("김담당"))
        .andExpect(jsonPath("$.managerPhone").value(PHONE))
        .andExpect(jsonPath("$.requestedAt").isString());
  }

  @Test
  void 승인된_뒤에도_Broker_상세는_요청_시각을_돌려주고_이벤트에는_연락처가_없다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    String companyId =
        JsonPath.read(
            register(userId, "key-1", BODY).andReturn().getResponse().getContentAsString(),
            "$.companyId");
    String requestedAt =
        JsonPath.read(
            brokerDetail(companyId).andReturn().getResponse().getContentAsString(),
            "$.requestedAt");

    // when
    ADMIN_JDBC.update(
        "UPDATE issuer.companies SET status = 'APPROVED', status_changed_at = ? WHERE id = ?::uuid",
        Timestamp.from(Instant.now().plusSeconds(60)),
        companyId);

    // then
    brokerDetail(companyId)
        .andExpect(jsonPath("$.status").value("APPROVED"))
        .andExpect(jsonPath("$.requestedAt").value(requestedAt));
    String payload =
        ADMIN_JDBC.queryForObject(
            "SELECT payload::text FROM issuer.integration_outboxes WHERE aggregate_id = ?",
            String.class,
            companyId);
    assertThat(payload).doesNotContain(PHONE).doesNotContain("홍길동").doesNotContain("김담당");
  }

  @Test
  void 반려된_기업을_재신청하면_요청_시각이_새로_저장된다() throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    String companyId =
        JsonPath.read(
            register(userId, "key-1", BODY).andReturn().getResponse().getContentAsString(),
            "$.companyId");
    ADMIN_JDBC.update(
        "UPDATE issuer.companies SET status = 'REJECTED', review_reason = '보완',"
            + " status_changed_at = status_changed_at + interval '1 minute' WHERE id = ?::uuid",
        companyId);
    Object before =
        ADMIN_JDBC.queryForObject(
            "SELECT registration_requested_at FROM issuer.companies WHERE id = ?::uuid",
            Object.class,
            companyId);

    // when
    ResultActions again =
        mockMvc.perform(
            post("/api/v1/companies/{id}/registration-requests", companyId)
                .header(HttpHeaders.AUTHORIZATION, bearer(userId))
                .header("Idempotency-Key", "key-2"));

    // then
    again.andExpect(status().isAccepted());
    Map<String, Object> row =
        ADMIN_JDBC.queryForMap(
            "SELECT registration_requested_at, status_changed_at FROM issuer.companies"
                + " WHERE id = ?::uuid",
            companyId);
    assertThat(row.get("registration_requested_at")).isNotEqualTo(before);
    assertThat(row.get("registration_requested_at")).isEqualTo(row.get("status_changed_at"));
  }

  @Test
  void 형식이_틀린_연락처로_등록하면_400이고_저장되지_않으며_연락처가_로그에_없다(CapturedOutput output) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");
    String invalid = BODY.replace(PHONE, "010-AB-1234");

    // when
    ResultActions result = register(userId, "key-1", invalid);

    // then
    result.andExpect(status().isBadRequest());
    assertThat(ADMIN_JDBC.queryForObject("SELECT count(*) FROM issuer.companies", Integer.class))
        .isZero();
    assertThat(output.getAll()).doesNotContain("010-AB-1234");
  }

  @Test
  void 등록에_성공해도_연락처가_로그에_남지_않는다(CapturedOutput output) throws Exception {
    // given
    long userId = createUser("ceo01", "ACTIVE");

    // when
    register(userId, "key-1", BODY).andExpect(status().isCreated());
    register(userId, "key-1", BODY.replace(PHONE, "010-1111-2222"));

    // then
    assertThat(output.getAll()).doesNotContain(PHONE).doesNotContain("010-1111-2222");
  }

  @Test
  void 증빙_목록은_소속_기업만_최신순으로_보여_주고_저장소_키를_싣지_않는다() throws Exception {
    // given
    long owner = createUser("ceo01", "ACTIVE");
    long other = createUser("ceo02", "ACTIVE");
    UUID company = createCompany("1234567890", owner);
    UUID otherCompany = createCompany("2234567890", other);
    insertDocument(company, owner, "BUSINESS_REGISTRATION", 0, "2026-12-01T00:00:00Z");
    insertDocument(company, owner, "BUSINESS_REGISTRATION", 1, "2026-12-02T00:00:00Z");
    insertDocument(otherCompany, other, "OTHER", 0, "2026-12-03T00:00:00Z");

    // when
    ResultActions mine = list(owner, company);
    ResultActions notMine = list(owner, otherCompany);
    ResultActions missing = list(owner, UUID.randomUUID());

    // then
    mine.andExpect(status().isOk())
        .andExpect(jsonPath("$.items.length()").value(2))
        .andExpect(jsonPath("$.items[0].version").value(1))
        .andExpect(jsonPath("$.items[0].documentType").value("BUSINESS_REGISTRATION"))
        .andExpect(jsonPath("$.items[0].objectRef").doesNotExist())
        .andExpect(jsonPath("$.items[0].checksum").doesNotExist());
    notMine.andExpect(status().isNotFound());
    missing.andExpect(status().isNotFound());
  }

  private ResultActions register(long userId, String key, String body) throws Exception {
    return mockMvc.perform(
        post("/api/v1/companies")
            .header(HttpHeaders.AUTHORIZATION, bearer(userId))
            .header("Idempotency-Key", key)
            .contentType(MediaType.APPLICATION_JSON)
            .content(body));
  }

  private ResultActions list(long userId, UUID companyId) throws Exception {
    return mockMvc.perform(
        get("/api/v1/companies/{id}/documents", companyId)
            .header(HttpHeaders.AUTHORIZATION, bearer(userId)));
  }

  private ResultActions brokerDetail(String companyId) throws Exception {
    return mockMvc.perform(
        get(BROKER_DETAIL, companyId)
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + BROKER_EVENT_TOKEN));
  }

  private String bearer(long userId) {
    return "Bearer " + jwtTokenProvider.issue(userId, "USER").value();
  }

  private static long createUser(String loginId, String status) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO issuer.users (login_id, role, status) VALUES (?, 'USER', ?) RETURNING id",
        Long.class,
        loginId,
        status);
  }

  private static UUID createCompany(String businessNumber, long ownerId) {
    UUID id =
        ADMIN_JDBC.queryForObject(
            "INSERT INTO issuer.companies (business_number, name, status) VALUES (?, '원코인',"
                + " 'PENDING') RETURNING id",
            UUID.class,
            businessNumber);
    ADMIN_JDBC.update(
        "INSERT INTO issuer.company_members (company_id, user_id, role) VALUES (?, ?, 'OWNER')",
        id,
        ownerId);
    return id;
  }

  private static void insertDocument(
      UUID company, long uploader, String type, int version, String uploadedAt) {
    ADMIN_JDBC.update(
        "INSERT INTO issuer.company_documents (company_id, document_type, version, object_ref,"
            + " checksum, uploaded_at, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
        company,
        type,
        version,
        "company-documents/" + UUID.randomUUID() + ".pdf",
        "a".repeat(64),
        Timestamp.from(Instant.parse(uploadedAt)),
        uploader);
  }
}
