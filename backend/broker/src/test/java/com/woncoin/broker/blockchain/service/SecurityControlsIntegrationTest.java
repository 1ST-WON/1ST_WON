package com.woncoin.broker.blockchain.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.broker.trading.dto.OrderApi.Create;
import com.woncoin.broker.trading.dto.OrderApi.Side;
import com.woncoin.broker.trading.service.OrderService;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.security.JwtTokenProvider;
import java.nio.file.Files;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

@Transactional
class SecurityControlsIntegrationTest extends IntegrationTestSupport {

  private static final UUID SECURITY = UUID.fromString("92000000-0000-4000-8000-000000000010");
  private static final UUID ACCOUNT = UUID.fromString("92000000-0000-4000-8000-000000000006");
  private static final String BASE = "/api/v1/securities/" + SECURITY;
  private static final String REGISTRATIONS = BASE + "/identity-registrations";
  private static final String TRADING =
      """
      {"reason":"운영 점검","expectedVersion":0}
      """;

  @Autowired private MockMvc mvc;
  @Autowired private JdbcTemplate jdbc;
  @Autowired private JwtTokenProvider tokens;
  @Autowired private OrderService orders;

  private String authorization;

  @BeforeEach
  void seed() throws Exception {
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    jdbc.update(
        "UPDATE broker.securities SET lifecycle_status='ISSUED', trading_status='OPEN', version=0 WHERE id=?",
        SECURITY);
    jdbc.update("UPDATE broker.securities_accounts SET status='ACTIVE' WHERE id=?", ACCOUNT);
    long staff =
        jdbc.queryForObject(
            "INSERT INTO broker.users(login_id, role, status) VALUES ('control-staff','STAFF','ACTIVE') RETURNING id",
            Long.class);
    authorization = "Bearer " + tokens.issue(staff, "STAFF").value();
  }

  @Test
  void 정지_요청을_보류하는_동안에도_신규_매수와_매도를_차단한다() throws Exception {
    // given
    String path = "/trading-suspensions";
    // when
    var first =
        submit(path, "stop", TRADING)
            .andExpect(status().isAccepted())
            .andExpect(jsonPath("$.status").value("ON_HOLD"))
            .andReturn()
            .getResponse();
    var replay =
        submit(path, "stop", TRADING).andExpect(status().isAccepted()).andReturn().getResponse();
    // then
    assertThat(replay.getContentAsString()).isEqualTo(first.getContentAsString());
    assertThat(replay.getHeader(HttpHeaders.LOCATION))
        .isEqualTo(first.getHeader(HttpHeaders.LOCATION));
    mvc.perform(
            get(first.getHeader(HttpHeaders.LOCATION))
                .header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("ON_HOLD"))
        .andExpect(jsonPath("$.phase").value("PAUSE"))
        .andExpect(jsonPath("$.tradingStatus").value("SUSPENDED"));
    assertThat(
            jdbc.queryForObject(
                "SELECT version FROM broker.securities WHERE id=?", Long.class, SECURITY))
        .isEqualTo(1L);
    assertThat(
            jdbc.queryForList(
                "SELECT status FROM broker.trading_control_actions WHERE security_id=?",
                String.class,
                SECURITY))
        .containsExactly("ON_HOLD");
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.chain_attempts a JOIN broker.chain_operations o ON o.id = a.operation_id WHERE o.security_id=?",
                Long.class,
                SECURITY))
        .isZero();
    submit(path, "stop", TRADING.replace("운영 점검", "다른 사유"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("COMMON-006"));
    submit(path, "fresh", TRADING.replace(":0", ":1")).andExpect(status().isConflict());
    for (Side side : Side.values()) {
      assertThatThrownBy(() ->
              orders.create(117, "order-" + side, new Create(ACCOUNT, SECURITY, side, "1", "900")))
          .isInstanceOf(BusinessException.class)
          .hasMessage("TRADE-004");
    }
  }

  @Test
  void 미지원_재개와_동결_요청은_작업을_생성하지_않는다() throws Exception {
    // given
    jdbc.update("UPDATE broker.securities SET trading_status='SUSPENDED' WHERE id=?", SECURITY);
    String restriction =
        """
        {"accountId":"%s","restrictionType":"FREEZE_PARTIAL","quantity":"1","reason":"점검","expectedVersion":0}
        """
            .formatted(ACCOUNT);
    // when
    var badQuantity = submit("/transfer-restrictions", "bad", restriction.replace("\"1\"", "1"));
    var freeze = submit("/transfer-restrictions", "freeze", restriction);
    var resume = submit("/trading-resumptions", "resume", TRADING);
    // then
    badQuantity.andExpect(status().isBadRequest());
    freeze
        .andExpect(status().isServiceUnavailable())
        .andExpect(jsonPath("$.code").value("COMMON-009"));
    resume
        .andExpect(status().isServiceUnavailable())
        .andExpect(jsonPath("$.code").value("COMMON-009"));
    assertThat(
            jdbc.queryForList(
                "SELECT operation_type FROM broker.chain_operations WHERE security_id=? AND operation_type IN ('TRADING_SUSPENSION','TRADING_RESUMPTION','TRANSFER_RESTRICTION')",
                String.class,
                SECURITY))
        .isEmpty();
    assertThat(
            jdbc.queryForObject(
                "SELECT trading_status FROM broker.securities WHERE id=?", String.class, SECURITY))
        .isEqualTo("SUSPENDED");
  }

  @Test
  void 정지는_직원_권한과_현재_버전을_요구하고_종료_중에는_재개를_거절한다() throws Exception {
    // given
    String path = "/trading-suspensions";
    // when
    mvc.perform(post(BASE + path).contentType(MediaType.APPLICATION_JSON).content(TRADING))
        .andExpect(status().isUnauthorized());
    var oldVersion = submit(path, "old", TRADING.replace(":0", ":1"));
    jdbc.update(
        "UPDATE broker.securities SET lifecycle_status='CLOSING', trading_status='CLOSED' WHERE id=?",
        SECURITY);
    var closed = submit("/trading-resumptions", "closed", TRADING);
    jdbc.update("UPDATE broker.users SET status='INACTIVE' WHERE login_id='control-staff'");
    var inactive = submit(path, "inactive", TRADING);
    // then
    oldVersion.andExpect(status().isConflict());
    closed.andExpect(status().isConflict());
    inactive.andExpect(status().isForbidden());
  }

  @Test
  void 계좌가_소유한_유효한_본인확인_기록과_주소_매핑으로만_등록_작업을_저장한다() throws Exception {
    // given
    UUID valid = verification("now() + interval '1 hour'");
    UUID expired = verification("now() - interval '1 hour'");
    UUID unrelated =
        jdbc.queryForObject(
            """
            WITH other_investor AS (INSERT INTO broker.investors DEFAULT VALUES RETURNING id)
            INSERT INTO broker.investor_verifications(investor_id,verification_type,status,verified_at)
            SELECT id,'IDENTITY','VERIFIED',now() FROM other_investor RETURNING id
            """,
            UUID.class);
    String path = "/identity-registrations";
    // when
    submit(path, "expired", identity(expired))
        .andExpect(status().isUnprocessableContent())
        .andExpect(jsonPath("$.code").value("IDENTITY-002"));
    submit(path, "unrelated", identity(unrelated))
        .andExpect(status().isUnprocessableContent())
        .andExpect(jsonPath("$.code").value("IDENTITY-002"));
    jdbc.update(
        "UPDATE broker.wallet_bindings SET status='REVOKED', valid_to=now() WHERE account_id=? AND status='ACTIVE'",
        ACCOUNT);
    submit(path, "no-wallet", identity(valid))
        .andExpect(status().isUnprocessableContent())
        .andExpect(jsonPath("$.code").value("IDENTITY-001"));
    jdbc.update(
        "INSERT INTO broker.wallet_bindings(account_id,chain_id,wallet_address,valid_from) VALUES (?,11155111,?,now())",
        ACCOUNT,
        "0x" + "f".repeat(40));
    var first =
        submit(path, "register", identity(valid))
            .andExpect(status().isAccepted())
            .andExpect(jsonPath("$.status").value("ON_HOLD"))
            .andReturn()
            .getResponse();
    var replay =
        submit(path, "register", identity(valid))
            .andExpect(status().isAccepted())
            .andReturn()
            .getResponse();
    // then
    assertThat(replay.getContentAsString()).isEqualTo(first.getContentAsString());
    assertThat(
            jdbc.queryForList(
                "SELECT r.status FROM broker.identity_registrations r JOIN broker.chain_operations o ON o.business_id=r.id WHERE o.security_id=? AND o.operation_type='IDENTITY_REGISTRATION'",
                String.class,
                SECURITY))
        .containsExactly("PENDING");
    submit(path, "duplicate", identity(valid)).andExpect(status().isConflict());
  }

  @Test
  void 등록_목록은_페이지와_상태_필터를_적용한다() throws Exception {
    // given
    UUID other = UUID.fromString("92000000-0000-4000-8000-000000000020");
    jdbc.update(
        """
        WITH new_investor AS (INSERT INTO broker.investors DEFAULT VALUES RETURNING id)
        INSERT INTO broker.securities_accounts (id, investor_id, institution_id)
        SELECT ?, new_investor.id, institution_id FROM broker.securities_accounts CROSS JOIN new_investor WHERE securities_accounts.id = ?
        """,
        other,
        ACCOUNT);
    UUID verifiedRecord = verification("NULL");
    UUID otherVerification =
        jdbc.queryForObject(
            """
            INSERT INTO broker.investor_verifications (investor_id, verification_type, status, verified_at)
            SELECT investor_id, 'IDENTITY', 'VERIFIED', now()
            FROM broker.securities_accounts WHERE id=? RETURNING id
            """,
            UUID.class,
            other);
    insertRegistration(ACCOUNT, verifiedRecord, "PENDING", "0x" + "1".repeat(40));
    insertRegistration(other, otherVerification, "VERIFIED", "0x" + "2".repeat(40));
    // when
    var all =
        mvc.perform(
            get(REGISTRATIONS)
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .header("status", "FAILED"));
    var second =
        mvc.perform(
            get(REGISTRATIONS)
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .param("page", "1")
                .param("size", "1"));
    var verified =
        mvc.perform(
            get(REGISTRATIONS)
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .param("status", "VERIFIED"));
    // then
    all.andExpect(status().isOk())
        .andExpect(jsonPath("$.page").value(0))
        .andExpect(jsonPath("$.size").value(20))
        .andExpect(jsonPath("$.totalCount").value(2))
        .andExpect(jsonPath("$.items[0].accountId").value(ACCOUNT.toString()))
        .andExpect(jsonPath("$.items[0].status").value("PENDING"))
        .andExpect(jsonPath("$.items[0].verifiedAt").value(nullValue()));
    second
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.page").value(1))
        .andExpect(jsonPath("$.size").value(1))
        .andExpect(jsonPath("$.totalCount").value(2))
        .andExpect(jsonPath("$.items.length()").value(1))
        .andExpect(jsonPath("$.items[0].accountId").value(other.toString()));
    verified
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalCount").value(1))
        .andExpect(jsonPath("$.items[0].status").value("VERIFIED"))
        .andExpect(jsonPath("$.items[0].verifiedAt").value("2026-12-04T01:00:00Z"));
    String accounts = "/api/v1/investor-onboarding/accounts";
    mvc.perform(
            get(accounts)
                .param("securityId", SECURITY.toString())
                .param("stage", "IDENTITY_COMPLETE")
                .header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalCount").value(1))
        .andExpect(jsonPath("$.items[0].accountId").value(other.toString()));
    mvc.perform(
            get(accounts + "/{id}", ACCOUNT)
                .param("securityId", SECURITY.toString())
                .header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.stage").value("IDENTITY_PENDING"));
    mvc.perform(get(accounts + "/{id}", other).header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.stage").value("IDENTITY_REQUIRED"));
  }

  @Test
  void 빈_등록_목록과_없는_종목을_구분한다() throws Exception {
    // given
    String missing = "/api/v1/securities/" + UUID.randomUUID() + "/identity-registrations";
    // when
    var empty =
        mvc.perform(
            get(REGISTRATIONS)
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .param("status", "FAILED"));
    var unknown = mvc.perform(get(missing).header(HttpHeaders.AUTHORIZATION, authorization));
    // then
    empty
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items").isEmpty())
        .andExpect(jsonPath("$.totalCount").value(0));
    unknown.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("COMMON-004"));
  }

  @Test
  void 잘못된_목록_필터와_조회_권한을_거절한다() throws Exception {
    // given
    var authenticated = get(REGISTRATIONS).header(HttpHeaders.AUTHORIZATION, authorization);
    // when
    var badStatus = mvc.perform(authenticated.param("status", "ON_HOLD"));
    var badPage =
        mvc.perform(
            get(REGISTRATIONS)
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .param("page", "-1"));
    var badSize =
        mvc.perform(
            get(REGISTRATIONS)
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .param("size", "101"));
    var anonymous = mvc.perform(get(REGISTRATIONS));
    jdbc.update("UPDATE broker.users SET status = 'INACTIVE' WHERE login_id = 'control-staff'");
    var inactive = mvc.perform(get(REGISTRATIONS).header(HttpHeaders.AUTHORIZATION, authorization));
    // then
    badStatus.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("COMMON-001"));
    badPage.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("COMMON-001"));
    badSize.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("COMMON-001"));
    anonymous.andExpect(status().isUnauthorized());
    inactive.andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("COMMON-003"));
  }

  private void insertRegistration(UUID account, UUID verification, String state, String wallet) {
    jdbc.update(
        """
        WITH binding AS (
          INSERT INTO broker.wallet_bindings (account_id, chain_id, wallet_address, valid_from)
          VALUES (?, 11155111, ?, now()) RETURNING id
        )
        INSERT INTO broker.identity_registrations
          (security_id, wallet_binding_id, verification_record_id, status, verified_at)
        SELECT ?, id, ?, ?, CASE WHEN ? = 'VERIFIED' THEN TIMESTAMPTZ '2026-12-04T01:00:00Z' END
        FROM binding
        """,
        account,
        wallet,
        SECURITY,
        verification,
        state,
        state);
  }

  private UUID verification(String expiryExpression) {
    return jdbc.queryForObject(
        """
        INSERT INTO broker.investor_verifications(investor_id,verification_type,status,verified_at,expires_at)
        SELECT investor_id,'IDENTITY','VERIFIED',now(),%s FROM broker.securities_accounts WHERE id=?
        RETURNING id
        """
            .formatted(expiryExpression),
        UUID.class,
        ACCOUNT);
  }

  private String identity(UUID verification) {
    return """
    {"accountId":"%s","verificationRecordId":"%s"}
    """
        .formatted(ACCOUNT, verification);
  }

  private ResultActions submit(String path, String key, String body) throws Exception {
    return mvc.perform(
        post(BASE + path)
            .header(HttpHeaders.AUTHORIZATION, authorization)
            .header("Idempotency-Key", key)
            .contentType(MediaType.APPLICATION_JSON)
            .content(body));
  }
}
