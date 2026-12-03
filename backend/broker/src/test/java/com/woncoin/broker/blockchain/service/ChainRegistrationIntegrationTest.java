package com.woncoin.broker.blockchain.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.times;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.blockchain.BlockchainQueryErrorCode;
import com.woncoin.broker.blockchain.ChainRegistrationErrorCode;
import com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType;
import com.woncoin.broker.blockchain.dto.ChainRegistration.Evidence;
import com.woncoin.broker.blockchain.dto.ChainRegistration.Request;
import com.woncoin.broker.blockchain.dto.ChainRegistration.Role;
import com.woncoin.broker.blockchain.dto.ChainRegistration.VerifiedContract;
import com.woncoin.broker.blockchain.dto.ChainRegistration.Work;
import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.security.JwtTokenProvider;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.ObjectMapper;

@TestPropertySource(properties = "BLOCKCHAIN_REGISTRATION_POLL_INTERVAL_MS=3600000")
class ChainRegistrationIntegrationTest extends IntegrationTestSupport {

  private static final String BLOCK = "0x" + "a".repeat(64);

  @Autowired private MockMvc mvc;
  @Autowired private JdbcTemplate jdbc;
  @Autowired private JwtTokenProvider tokens;
  @Autowired private ObjectMapper mapper;
  @Autowired private ChainRegistrationWorker worker;
  @Autowired private ChainRegistrationService registration;
  @MockitoBean private ChainRegistrationVerifier verifier;

  private String authorization;
  private long staffId;

  @BeforeEach
  void createStaff() {
    ADMIN_JDBC.execute("TRUNCATE broker.chain_registration_requests");
    staffId =
        jdbc.queryForObject(
            """
            INSERT INTO broker.users (login_id, role, status)
            VALUES ('chain-registration-staff', 'STAFF', 'ACTIVE') RETURNING id
            """,
            Long.class);
    authorization = "Bearer " + tokens.issue(staffId, "STAFF").value();
  }

  @Test
  void 등록_요청과_작업을_커밋하고_동일_요청의_접수_응답을_재사용한다() throws Exception {
    // given
    UUID securityId = seedSecurity();
    Request request = request("1");
    String body = mapper.writeValueAsString(request);
    // when
    var response =
        submit(securityId, "registration-once", body)
            .andExpect(status().isAccepted())
            .andExpect(header().string(HttpHeaders.LOCATION, resultPath(securityId)))
            .andReturn()
            .getResponse()
            .getContentAsString();
    var replay =
        submit(securityId, "registration-once", body)
            .andExpect(status().isAccepted())
            .andReturn()
            .getResponse()
            .getContentAsString();
    // then
    assertThat(mapper.readTree(response)).isEqualTo(mapper.readTree(replay));
    UUID operationId = UUID.fromString(mapper.readTree(response).path("operationId").stringValue());
    assertThat(
            jdbc.queryForObject(
                """
                SELECT setup_tx_hashes ->> 1 FROM broker.chain_registration_requests WHERE operation_id = ?
                """,
                String.class,
                operationId))
        .isEqualTo(request.setupTxHashes().get(1));
    submit(securityId, "registration-once", body.replace("demo-salt", "other-salt"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("COMMON-006"));
    submit(securityId, "registration-new-key", body)
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("TOKEN-001"));
    view(securityId).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("PENDING"));
  }

  @Test
  void 내부_등록_접수도_같은_종목_조회에서_확인한다() throws Exception {
    // given
    UUID securityId = seedSecurity();
    Request request = request("5");
    view(securityId).andExpect(status().isNotFound());
    // when
    var accepted = registration.register(securityId, request);
    // then
    assertThat(accepted.phase()).isEqualTo("VALIDATE");
    assertThat(accepted.verifiedBlockHash()).isNull();
    view(securityId)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.operationId").value(accepted.operationId().toString()))
        .andExpect(jsonPath("$.operationStatus").value("PENDING"))
        .andExpect(
            jsonPath("$.registrations[0].registrationId")
                .value(accepted.registrationId().toString()));
  }

  @Test
  void 저장된_원본을_다시_읽어_확정_대기에서_등록_검증까지_진행한다() throws Exception {
    // given
    UUID securityId = seedSecurity();
    Request request = request("2");
    submit(securityId, "registration-retry", mapper.writeValueAsString(request))
        .andExpect(status().isAccepted());
    given(verifier.configured()).willReturn(true);
    given(verifier.verify(any()))
        .willThrow(new BusinessException(BlockchainQueryErrorCode.BLOCK_NOT_FINALIZED))
        .willThrow(new BusinessException(BlockchainQueryErrorCode.RPC_UNAVAILABLE))
        .willAnswer(call -> evidence(call.getArgument(0)));
    var captured = ArgumentCaptor.forClass(Work.class);
    // when
    worker.processNext();
    String waiting =
        jdbc.queryForObject(
            """
            SELECT status FROM broker.chain_operations WHERE security_id = ?
            """,
            String.class,
            securityId);
    worker.processNext();
    var held = view(securityId);
    worker.processNext();
    var verified = view(securityId);
    // then
    assertThat(waiting).isEqualTo("WAITING_FINALITY");
    held.andExpect(jsonPath("$.status").value("PENDING"))
        .andExpect(jsonPath("$.operationStatus").value("ON_HOLD"))
        .andExpect(jsonPath("$.failureCode").value("BC-001"));
    verified
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("VERIFIED"))
        .andExpect(jsonPath("$.operationStatus").value("COMPLETED"))
        .andExpect(jsonPath("$.failureCode").isEmpty())
        .andExpect(jsonPath("$.registrations.length()").value(9))
        .andExpect(jsonPath("$.registrations[0].verifiedBlockHash").value(BLOCK));
    then(verifier).should(times(3)).verify(captured.capture());
    assertThat(captured.getValue().request()).isEqualTo(request);
    assertThat(
            jdbc.queryForObject(
                """
                SELECT count(*) FROM broker.contract_role_bindings r
                JOIN broker.contract_registrations c ON c.id = r.contract_id WHERE c.security_id = ?
                """,
                Long.class,
                securityId))
        .isEqualTo(1);
    assertThat(
            jdbc.queryForList(
                """
                SELECT e.event_type FROM broker.chain_operation_step_events e
                JOIN broker.chain_operation_steps s ON s.id = e.step_id
                JOIN broker.chain_operations o ON o.id = s.operation_id
                WHERE o.security_id = ? ORDER BY e.occurred_at
                """,
                String.class,
                securityId))
        .containsExactly("FAILED", "RECOVERED");
  }

  @Test
  void 잘못된_권한을_실패로_기록하고_검증되지_않은_주소는_확정하지_않는다() throws Exception {
    // given
    UUID securityId = seedSecurity();
    submit(securityId, "registration-invalid-role", mapper.writeValueAsString(request("3")))
        .andExpect(status().isAccepted());
    given(verifier.configured()).willReturn(true);
    given(verifier.verify(any()))
        .willThrow(new BusinessException(ChainRegistrationErrorCode.INVALID_ROLE));
    // when
    worker.processNext();
    var result = view(securityId);
    // then
    result
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("FAILED"))
        .andExpect(jsonPath("$.failureCode").value("TOKEN-003"))
        .andExpect(jsonPath("$.registrations[0].verifiedBlockHash").isEmpty());
  }

  @Test
  void 직원_권한이_없으면_등록과_조회를_막는다() throws Exception {
    // given
    UUID securityId = seedSecurity();
    String body = mapper.writeValueAsString(request("4"));
    // when
    var anonymousPost =
        mvc.perform(
            post(submitPath(securityId)).contentType(MediaType.APPLICATION_JSON).content(body));
    var anonymousGet = mvc.perform(get(resultPath(securityId)));
    jdbc.update("UPDATE broker.users SET status = 'INACTIVE' WHERE id = ?", staffId);
    var inactivePost = submit(securityId, "registration-forbidden", body);
    var inactiveGet = view(securityId);
    // then
    anonymousPost.andExpect(status().isUnauthorized());
    anonymousGet.andExpect(status().isUnauthorized());
    inactivePost.andExpect(status().isForbidden());
    inactiveGet.andExpect(status().isForbidden());
  }

  private Evidence evidence(Work work) {
    var contracts =
        Arrays.stream(ContractType.values())
            .map(type ->
                new VerifiedContract(
                    type,
                    type == ContractType.TOKEN
                        ? work.request().tokenAddress()
                        : work.request().contractAddresses().get(type.key()),
                    "0x" + "b".repeat(64),
                    work.request().creationTxHash()))
            .toList();
    return new Evidence(
        BLOCK,
        "4.1.3",
        contracts,
        List.of(new Role(ContractType.TOKEN, "OWNER", "0x" + "c".repeat(40))));
  }

  static Request request(String namespace) {
    Map<String, String> addresses = new LinkedHashMap<>();
    for (ContractType type : ContractType.values()) {
      if (type != ContractType.TOKEN) {
        addresses.put(type.key(), "0x" + namespace.repeat(38) + "%02x".formatted(type.ordinal()));
      }
    }
    return new Request(
        "demo-salt",
        "0x" + namespace.repeat(40),
        addresses,
        "0x" + namespace.repeat(62) + "01",
        List.of(
            "0x" + namespace.repeat(62) + "02",
            "0x" + namespace.repeat(62) + "03",
            "0x" + namespace.repeat(62) + "04"));
  }

  private UUID seedSecurity() {
    return jdbc.queryForObject(
        """
        WITH review AS (
          INSERT INTO broker.project_reviews (external_project_id)
          VALUES (gen_random_uuid()) RETURNING id
        ), application AS (
          INSERT INTO broker.issuance_applications (review_id, desired_quantity, desired_unit_price)
          SELECT id, 10000, 10000 FROM review RETURNING id
        ), offering AS (
          INSERT INTO broker.offerings (application_id, target_quantity, unit_price, subscription_limit,
                                        margin_rate_bps, status, title, disclosure_version)
          SELECT id, 10000, 10000, 3000, 10000, 'FILING_APPROVED', 'WattON', 0 FROM application RETURNING id
        )
        INSERT INTO broker.securities (offering_id, security_code, name, fee_rate_bps)
        SELECT id, gen_random_uuid()::text, 'WattON demo', 20 FROM offering RETURNING id
        """,
        UUID.class);
  }

  private ResultActions submit(UUID securityId, String key, String body) throws Exception {
    return mvc.perform(
        post(submitPath(securityId))
            .header(HttpHeaders.AUTHORIZATION, authorization)
            .header("Idempotency-Key", key)
            .contentType(MediaType.APPLICATION_JSON)
            .content(body));
  }

  private ResultActions view(UUID securityId) throws Exception {
    return mvc.perform(
        get(resultPath(securityId)).header(HttpHeaders.AUTHORIZATION, authorization));
  }

  private String submitPath(UUID id) {
    return "/api/v1/securities/" + id + "/chain-registrations";
  }

  private String resultPath(UUID id) {
    return "/api/v1/securities/" + id + "/chain-registration";
  }
}
