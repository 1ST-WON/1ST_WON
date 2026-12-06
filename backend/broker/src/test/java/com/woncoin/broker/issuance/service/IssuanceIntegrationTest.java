package com.woncoin.broker.issuance.service;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.blockchain.repository.SettlementSnapshotRepository;
import com.woncoin.broker.blockchain.service.IssuanceChain;
import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.broker.issuance.dto.IssuanceDtos.*;
import com.woncoin.broker.issuance.repository.IssuanceRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.integration.OutboxWriter;
import com.woncoin.common.security.JwtTokenProvider;
import java.math.BigInteger;
import java.nio.file.Files;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.web3j.crypto.Hash;
import tools.jackson.databind.ObjectMapper;

@Transactional
@TestPropertySource(
    properties = "BLOCKCHAIN_OWNER_ADDRESS=0x8888888888888888888888888888888888888888")
@TestPropertySource(properties = "ISSUER_BROKER_SERVICE_TOKEN=issuer-performance-report-test-token")
class IssuanceIntegrationTest extends IntegrationTestSupport {
  private static final UUID SECURITY = UUID.fromString("92000000-0000-4000-8000-000000000010");
  private static final UUID OFFERING = UUID.fromString("92000000-0000-4000-8000-000000000009");
  private static final String TOKEN = "0x" + "1".repeat(40),
      TARGET = "0x" + "2".repeat(40),
      BLOCK = "0x" + "3".repeat(64),
      TX = "0x" + "4".repeat(64);
  @Autowired IssuanceService service;
  @Autowired IssuanceRepository repository;
  @Autowired SettlementSnapshotRepository snapshots;
  @Autowired TransactionTemplate transactions;
  @Autowired JdbcTemplate jdbc;
  @Autowired JdbcClient client;
  @Autowired ObjectMapper mapper;
  @Autowired OutboxWriter outbox;
  @Autowired JwtTokenProvider tokens;
  @Autowired MockMvc mvc;
  @MockitoBean IssuanceChain chain;

  @Test
  void approvesAndReconcilesOnce() throws Exception {
    // given
    var request = seed(10000);
    String actor = Long.toString(activeStaffId());
    UUID id = service.create(actor, "create", SECURITY, request).issuanceId();
    assertThat(service.create(actor, "create", SECURITY, request).issuanceId()).isEqualTo(id);
    assertThatThrownBy(() -> service.create(actor, "other", SECURITY, request))
        .isInstanceOf(BusinessException.class);
    var manifest = service.manifest(id);
    assertThat(manifest.amounts()).containsExactly("2500", "2500", "2500", "2500");
    when(chain.verifyApproval(
            eq(TX),
            anyString(),
            eq(TARGET),
            eq(TOKEN),
            eq(manifest.allocationHash()),
            eq(BigInteger.valueOf(10000))))
        .thenReturn(BLOCK);
    // when
    assertThatThrownBy(() -> service.approve(actor, "invalid", id, new Approve(BLOCK)))
        .isInstanceOf(BusinessException.class);
    assertThat(repository.operations(id)).isEmpty();
    service.approve(actor, "approve", id, new Approve(TX));
    UUID operation = repository.operations(id).getFirst();
    jdbc.update("UPDATE broker.chain_operations SET status='RECONCILING' WHERE id=?", operation);
    jdbc.update(
        """
        INSERT INTO broker.chain_attempts(operation_id,step_id,chain_id,signer_address,nonce,tx_hash,submission_status,
        signed_at,receipt_status,block_hash,block_number)
        SELECT operation_id,id,11155111,?,3,?,'FINALIZED',now(),1,?,123
        FROM broker.chain_operation_steps WHERE operation_id=? AND step_type='ISSUE'
        """,
        "0x" + "5".repeat(40),
        TX,
        BLOCK,
        operation);
    var logs = new ArrayList<Map<String, Object>>();
    logs.add(
        log(
            TARGET,
            List.of(
                Hash.sha3String("AllocationIssued(bytes32,bytes32,uint256)"),
                manifest.workKey(),
                manifest.allocationHash()),
            0,
            10000));
    for (int i = 0; i < 4; i++) {
      String wallet = manifest.addresses().get(i);
      logs.add(
          log(
              TOKEN,
              List.of(
                  Hash.sha3String("Transfer(address,address,uint256)"),
                  "0x" + "0".repeat(64),
                  "0x" + "0".repeat(24) + wallet.substring(2)),
              i + 1,
              2500));
      when(chain.balance(TOKEN, wallet, BLOCK)).thenReturn(BigInteger.valueOf(2500));
    }
    var receipt = mapper.valueToTree(Map.of("status", "0x1", "blockHash", BLOCK, "logs", logs));
    when(chain.receipt(TX)).thenReturn(receipt);
    when(chain.isCanonical(receipt, BLOCK)).thenReturn(true);
    when(chain.supply(TOKEN, BLOCK)).thenReturn(BigInteger.valueOf(10000));
    var reconcile =
        new IssuanceReconciliation(
            repository, service, chain, snapshots, transactions, client, outbox);
    reconcile.reconcile(id);
    reconcile.reconcile(id);
    // then
    assertThat(service.status(id).ledgerStatus()).isEqualTo("APPLIED");
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.rights_ledger_entries WHERE operation_id=?",
                Integer.class,
                operation))
        .isEqualTo(4);
    assertThat(
            jdbc.queryForObject(
                "SELECT trading_status FROM broker.securities WHERE id=?", String.class, SECURITY))
        .isEqualTo("NOT_OPEN");
    assertThat(
            jdbc.queryForList(
                """
                SELECT payload->>'securityId' FROM broker.integration_outboxes
                WHERE event_type='PROJECT_SECURITY_ISSUED' AND payload->>'securityId'=?
                """,
                String.class,
                SECURITY.toString()))
        .containsExactly(SECURITY.toString());
    reviewAndCalculate();
  }

  private void reviewAndCalculate() throws Exception {
    UUID project = UUID.fromString("92000000-0000-4000-8000-000000000002");
    UUID company = UUID.randomUUID();
    UUID report = UUID.randomUUID();
    UUID document = UUID.randomUUID();
    jdbc.update(
        "UPDATE broker.project_reviews SET company_id=? WHERE external_project_id=?",
        company,
        project);
    Long actor =
        jdbc.queryForObject(
            """
            INSERT INTO broker.users (login_id, role, status) VALUES ('performance-review-test','STAFF','ACTIVE')
            RETURNING id
            """,
            Long.class);
    String staff = "Bearer " + tokens.issue(actor, "STAFF").value();
    String issuer = "Bearer issuer-performance-report-test-token";
    String event =
        """
        {"eventId":"%s","eventType":"PERFORMANCE_REPORT_SUBMITTED","aggregateId":"%s",
         "occurredAt":"2026-12-05T00:00:00Z","payload":{"reportId":"%s","projectId":"%s",
         "companyId":"%s","securityId":"%s","periodStart":"2026-11-01","periodEnd":"2026-11-30",
         "summary":"Demo report","submittedAt":"2026-12-05T00:00:00Z","documents":[
          {"documentId":"%s","documentType":"OTHER","version":1,
           "objectRef":"project-documents/%s.pdf","checksum":"%s"}]}}
        """
            .formatted(
                UUID.randomUUID(),
                project,
                report,
                project,
                company,
                SECURITY,
                document,
                document,
                "a".repeat(64));
    String inbox = "/api/v1/internal/issuer/events";
    mvc.perform(
            post(inbox)
                .header("Authorization", issuer)
                .contentType("application/json")
                .content(event))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("APPLIED"));
    mvc.perform(
            post(inbox)
                .header("Authorization", issuer)
                .contentType("application/json")
                .content(event))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("DUPLICATE"));
    String reports = "/api/v1/performance-reports";
    mvc.perform(get(reports)).andExpect(status().isUnauthorized());
    mvc.perform(get(reports).param("status", "SUBMITTED").header("Authorization", staff))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].reportId").value(report.toString()));
    mvc.perform(get(reports + "/" + report).header("Authorization", staff))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.documentIds[0]").value(document.toString()));
    String decision = reports + "/" + report + "/decisions";
    mvc.perform(
            post(decision)
                .header("Authorization", staff)
                .header("Idempotency-Key", "invalid")
                .contentType("application/json")
                .content("{\"decision\":\"REJECTED\"}"))
        .andExpect(status().isBadRequest());
    mvc.perform(
            post(decision)
                .header("Authorization", staff)
                .header("Idempotency-Key", "approve")
                .contentType("application/json")
                .content("{\"decision\":\"APPROVED\"}"))
        .andExpect(status().isAccepted())
        .andExpect(jsonPath("$.status").value("APPROVED"));
    mvc.perform(
            post(decision)
                .header("Authorization", staff)
                .header("Idempotency-Key", "approve")
                .contentType("application/json")
                .content("{\"decision\":\"APPROVED\"}"))
        .andExpect(status().isAccepted())
        .andExpect(jsonPath("$.status").value("APPROVED"));
    mvc.perform(
            get("/api/v1/internal/issuer/projects/" + project + "/performance-reports")
                .header("Authorization", issuer)
                .header("X-Issuer-Project-Id", project.toString()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].reviewStatus").value("APPROVED"));
    mvc.perform(
            post("/api/v1/securities/" + SECURITY + "/distribution-rounds")
                .header("Authorization", staff)
                .header("Idempotency-Key", "round")
                .contentType("application/json")
                .content(
                    """
                    {"reportId":"%s","recordAt":"%s","timezone":"Asia/Seoul","distributableAmount":"10000"}
                    """
                        .formatted(report, Instant.now())))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.status").value("CALCULATED"))
        .andExpect(jsonPath("$.issuerAmount").value("6000"));

    UUID rejected = UUID.randomUUID();
    String rejectedEvent =
        event
            .replace(report.toString(), rejected.toString())
            .replace(
                mapper.readTree(event).path("eventId").asString(), UUID.randomUUID().toString());
    mvc.perform(
            post(inbox)
                .header("Authorization", issuer)
                .contentType("application/json")
                .content(rejectedEvent))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.outcome").value("APPLIED"));
    mvc.perform(
            post(reports + "/" + rejected + "/decisions")
                .header("Authorization", staff)
                .header("Idempotency-Key", "reject")
                .contentType("application/json")
                .content("{\"decision\":\"REJECTED\",\"reason\":\"Evidence missing\"}"))
        .andExpect(status().isAccepted())
        .andExpect(jsonPath("$.status").value("REJECTED"));
    mvc.perform(
            get("/api/v1/internal/issuer/projects/" + project + "/performance-reports")
                .header("Authorization", issuer)
                .header("X-Issuer-Project-Id", project.toString()))
        .andExpect(status().isOk())
        .andExpect(
            jsonPath("$.items[?(@.reportId == '%s')].reason".formatted(rejected))
                .value(org.hamcrest.Matchers.hasItem("Evidence missing")));
  }

  @Test
  void rejectsInsufficientPaidQuantity() throws Exception {
    // given
    var request = seed(9999);
    String actor = Long.toString(activeStaffId());
    // when
    // then
    assertThatThrownBy(() -> service.create(actor, "short", SECURITY, request))
        .isInstanceOf(BusinessException.class);
  }

  private Map<String, Object> log(String emitter, List<String> topics, int index, int quantity) {
    return Map.of(
        "address",
        emitter,
        "topics",
        topics,
        "data",
        "0x" + IssuanceChain.word(BigInteger.valueOf(quantity)),
        "logIndex",
        "0x" + index,
        "transactionHash",
        TX,
        "blockHash",
        BLOCK);
  }

  @Test
  void 비활성화한_직원의_발행_조회와_기존_요청_재생을_거부한다() throws Exception {
    // given
    var request = seed(10000);
    long actor = activeStaffId();
    String auth = "Bearer " + tokens.issue(actor, "STAFF").value();
    String createPath = "/api/v1/securities/" + SECURITY + "/issuances";
    UUID id = service.create(Long.toString(actor), "staff-create", SECURITY, request).issuanceId();
    String detailPath = "/api/v1/issuances/" + id;

    // when
    mvc.perform(get(detailPath).header("Authorization", auth)).andExpect(status().isOk());
    mvc.perform(get(detailPath + "/manifest").header("Authorization", auth))
        .andExpect(status().isOk());
    jdbc.update("UPDATE broker.users SET status='INACTIVE' WHERE id=?", actor);

    // then
    mvc.perform(get(detailPath).header("Authorization", auth))
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("$.code").value("COMMON-003"));
    mvc.perform(get(detailPath + "/manifest").header("Authorization", auth))
        .andExpect(status().isForbidden());
    mvc.perform(
            post(createPath)
                .header("Authorization", auth)
                .header("Idempotency-Key", "staff-create")
                .contentType("application/json")
                .content(mapper.writeValueAsString(request)))
        .andExpect(status().isForbidden());
    mvc.perform(
            post(detailPath + "/owner-approvals")
                .header("Authorization", auth)
                .header("Idempotency-Key", "inactive-approval")
                .contentType("application/json")
                .content(mapper.writeValueAsString(new Approve(TX))))
        .andExpect(status().isForbidden());
  }

  private long activeStaffId() {
    return jdbc.queryForObject(
        "INSERT INTO broker.users (login_id, role, status) VALUES (?, 'STAFF', 'ACTIVE') RETURNING id",
        Long.class,
        UUID.randomUUID().toString());
  }

  private Create seed(int paid) throws Exception {
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    UUID run =
        id(
            "INSERT INTO broker.allocation_runs(offering_id,valid_total,allocated_total,status) VALUES(?,10000,10000,'CONFIRMED') RETURNING id",
            OFFERING);
    UUID payment =
        id(
            "INSERT INTO broker.payment_reconciliation_runs(allocation_run_id,valid_paid_quantity,status) VALUES(?,?,'CONFIRMED') RETURNING id",
            run,
            paid);
    UUID registration =
        id(
            "INSERT INTO broker.electronic_registrations(allocation_run_id,payment_reconciliation_id,approved_quantity,status) VALUES(?,?,10000,'APPROVED') RETURNING id",
            run,
            payment);
    for (int i = 0; i < 4; i++) {
      UUID investor = id("INSERT INTO broker.investors DEFAULT VALUES RETURNING id");
      UUID account =
          id(
              "INSERT INTO broker.securities_accounts(investor_id,institution_id) VALUES(?,'92000000-0000-4000-8000-000000000004') RETURNING id",
              investor);
      UUID ack =
          id(
              "INSERT INTO broker.disclosure_acks(account_id,offering_id,disclosure_version) VALUES(?,?,0) RETURNING id",
              account,
              OFFERING);
      UUID subscription =
          id(
              "INSERT INTO broker.subscriptions(account_id,offering_id,acknowledgment_id,quantity,required_margin) VALUES(?,?,?,2500,0) RETURNING id",
              account,
              OFFERING,
              ack);
      UUID line =
          id(
              "INSERT INTO broker.allocation_lines(allocation_run_id,subscription_id,allocated_quantity) VALUES(?,?,2500) RETURNING id",
              run,
              subscription);
      jdbc.update(
          "INSERT INTO broker.subscription_payments(allocation_run_id,allocation_line_id,valid_paid_quantity,status) VALUES(?,?,2500,'PAID')",
          run,
          line);
      jdbc.update(
          "INSERT INTO broker.wallet_bindings(account_id,chain_id,wallet_address,valid_from) VALUES(?,11155111,?,now())",
          account,
          "0x" + String.valueOf(i + 1).repeat(40));
    }
    jdbc.update(
        """
        INSERT INTO broker.contract_registrations(security_id,chain_id,contract_type,contract_address,abi_version,status,verified_block_hash,verified_at)
        VALUES (?,11155111,'Token',?,'1','VERIFIED',?,now()), (?,11155111,'InitialIssuance',?,'1','VERIFIED',?,now())
        """,
        SECURITY,
        TOKEN,
        BLOCK,
        SECURITY,
        TARGET,
        BLOCK);
    return new Create(registration, run);
  }

  private UUID id(String sql, Object... args) {
    return jdbc.queryForObject(sql, UUID.class, args);
  }
}
