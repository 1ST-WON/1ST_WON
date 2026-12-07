package com.woncoin.broker.blockchain.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.mockito.BDDMockito.given;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.blockchain.BlockchainQueryErrorCode;
import com.woncoin.broker.blockchain.dto.OperationStatus.ChainStatus;
import com.woncoin.broker.blockchain.dto.TransactionAttempt.SubmissionStatus;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.ChainBalances;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.LedgerBalances;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.Outcome;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.VerifiedTransfer;
import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.security.JwtTokenProvider;
import java.math.BigInteger;
import java.nio.file.Files;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@Transactional
class BlockchainQueryIntegrationTest extends IntegrationTestSupport {

  private static final UUID SECURITY = UUID.fromString("92000000-0000-4000-8000-000000000010");
  private static final UUID ACCOUNT = UUID.fromString("92000000-0000-4000-8000-000000000006");
  private static final String BLOCK = "0x" + "a".repeat(64);
  private static final String TX = "0x" + "b".repeat(64);

  @Autowired private BlockchainQueryService queries;
  @Autowired private SettlementReconciliation reconciliation;
  @Autowired private JdbcTemplate jdbc;
  @Autowired private MockMvc mvc;
  @Autowired private JwtTokenProvider tokens;
  @MockitoBean private SepoliaRpc rpc;

  @Test
  void 장부_복구_스냅샷을_재요청해도_같은_증빙을_사용한다() throws Exception {
    // given
    seed();
    UUID operation =
        insertId(
            """
            INSERT INTO broker.chain_operations
              (security_id, operation_type, business_id, work_key, payload_hash, chain_id, phase)
            VALUES (?, 'EXECUTION', gen_random_uuid(), '0x' || repeat('1', 64),
                    '0x' || repeat('2', 64), 11155111, 'TRANSFER') RETURNING id
            """,
            SECURITY);
    UUID buyer =
        insertId(
            """
            WITH new_investor AS (INSERT INTO broker.investors DEFAULT VALUES RETURNING id)
            INSERT INTO broker.securities_accounts (investor_id, institution_id)
            SELECT new_investor.id, institution_id FROM broker.securities_accounts CROSS JOIN new_investor WHERE securities_accounts.id = ?
            RETURNING id
            """,
            ACCOUNT);
    var transfer =
        new VerifiedTransfer(operation, SECURITY, BLOCK, ACCOUNT, buyer, BigInteger.ONE, true);
    var chain =
        new ChainBalances(
            BLOCK, 100, BigInteger.ONE, BigInteger.ZERO, Map.of(buyer, BigInteger.ONE));
    var ledger = new LedgerBalances(BLOCK, 7, Map.of(ACCOUNT, BigInteger.ONE));
    given(rpc.finalizedBlockNumber(BLOCK)).willReturn(BigInteger.valueOf(100));

    // when
    var captured = reconciliation.capture(transfer, chain, ledger);
    var repeated = reconciliation.capture(transfer, chain, ledger);
    var snapshot = queries.getLedgerSnapshot(SECURITY, BLOCK, null);

    // then
    assertThat(captured.outcome()).isEqualTo(Outcome.RETRY_LEDGER_ONLY);
    assertThat(repeated.snapshotId()).isEqualTo(captured.snapshotId());
    assertThat(snapshot.balances())
        .extracting("pendingDbDelta")
        .containsExactlyInAnyOrder("-1", "1");
    assertThat(
            jdbc.queryForList(
                "SELECT status FROM broker.reconciliation_cases WHERE operation_id = ?",
                String.class,
                operation))
        .containsExactly("RETRY_PENDING");
  }

  @Test
  void 제출_전_거절과_리버트와_결과_불명을_구분하고_해시로_역조회한다() throws Exception {
    // given
    seed();
    given(rpc.chainId()).willReturn(11155111L);
    UUID operation =
        insertId(
            """
            INSERT INTO broker.chain_operations
              (security_id, operation_type, business_id, work_key, payload_hash, chain_id, phase)
            VALUES (?, 'EXECUTION', gen_random_uuid(), '0x' || repeat('1', 64),
                    '0x' || repeat('2', 64), 11155111, 'TRANSFER') RETURNING id
            """,
            SECURITY);
    UUID step =
        insertId(
            """
            INSERT INTO broker.chain_operation_steps (operation_id, step_type, sequence)
            VALUES (?, 'TRANSFER', 1) RETURNING id
            """,
            operation);
    jdbc.update(
        """
        INSERT INTO broker.chain_attempts
          (operation_id, chain_id, signer_address, nonce, submission_status, step_id, failure_code)
        VALUES (?, 11155111, '0x' || repeat('3', 40), 1, 'REJECTED', ?, 'BC-003')
        """,
        operation,
        step);
    UUID reverted =
        insertId(
            """
            INSERT INTO broker.chain_attempts
              (operation_id, chain_id, signer_address, nonce, submission_status, step_id, failure_code,
               signed_at, submitted_at, tx_hash, receipt_status, block_number, block_hash)
            VALUES (?, 11155111, '0x' || repeat('3', 40), 2, 'REVERTED', ?, 'BC-004',
                    now(), now(), ?, 0, 10, ?) RETURNING id
            """,
            operation,
            step,
            TX,
            BLOCK);
    jdbc.update(
        """
        INSERT INTO broker.chain_attempts
          (operation_id, chain_id, signer_address, nonce, submission_status, step_id,
           failure_code, signed_at, tx_hash)
        VALUES (?, 11155111, '0x' || repeat('3', 40), 3, 'UNKNOWN', ?, 'BC-005',
                now() + interval '1 second', '0x' || repeat('c', 64))
        """,
        operation,
        step);
    // when
    var status = queries.getOperation(operation);
    var attempt = queries.getTransactionAttempt("0x" + TX.substring(2).toUpperCase(Locale.ROOT));
    // then
    assertThat(status.steps())
        .singleElement()
        .satisfies(result -> assertThat(result.stepId()).isEqualTo(step));
    assertThat(status.chainStatus()).isEqualTo(ChainStatus.UNKNOWN);
    assertThat(status.failureCode()).isEqualTo("BC-005");
    assertThat(status.attempts())
        .extracting(result -> result.submissionStatus())
        .containsExactly(
            SubmissionStatus.REJECTED, SubmissionStatus.REVERTED, SubmissionStatus.UNKNOWN);
    assertThat(status.attempts().getFirst().txHash()).isNull();
    assertThat(attempt.attemptId()).isEqualTo(reverted);
    assertThat(attempt.receiptStatus()).isZero();
    assertThat(attempt.nonce()).isEqualTo("2");
    assertThat(queries.getOperation(operation)).isEqualTo(status);
    long staff =
        jdbc.queryForObject(
            "INSERT INTO broker.users(login_id,role,status) VALUES ('chain-history-test','STAFF','ACTIVE') RETURNING id",
            Long.class);
    String authorization = "Bearer " + tokens.issue(staff, "STAFF").value();
    mvc.perform(get("/api/v1/chain-operations")).andExpect(status().isUnauthorized());
    mvc.perform(
            get("/api/v1/chain-operations")
                .param("operationType", "EXECUTION")
                .param("securityId", SECURITY.toString())
                .param("status", "PENDING")
                .header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].operationId").value(operation.toString()))
        .andExpect(jsonPath("$.items[0].attemptCount").value(3));
    mvc.perform(
            get(
                    "/api/v1/chain-transaction-attempts/{txHash}",
                    "0x" + TX.substring(2).toUpperCase(Locale.ROOT))
                .header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.operationId").value(operation.toString()))
        .andExpect(jsonPath("$.attemptId").value(reverted.toString()));
    mvc.perform(
            get("/api/v1/chain-transaction-attempts/{txHash}", "0x" + "d".repeat(64))
                .header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isNotFound());
    mvc.perform(
            get("/api/v1/chain-transaction-attempts/{txHash}", "0x12")
                .header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isBadRequest());
    mvc.perform(
            get("/api/v1/chain-operations/{id}", operation)
                .header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.attempts[1].attemptId").value(reverted.toString()))
        .andExpect(jsonPath("$.attempts[1].nonce").value("2"))
        .andExpect(jsonPath("$.attempts[1].blockNumber").value("10"));
  }

  @Test
  void 같은_확정_블록의_최신_장부_버전에서_계좌_스냅샷을_조회한다() throws Exception {
    // given
    seed();
    given(rpc.finalizedBlockNumber(BLOCK)).willReturn(BigInteger.TEN);
    insertId(
        """
        INSERT INTO broker.ledger_snapshots
          (security_id, block_hash, block_number, ledger_version, total_supply, cumulative_burned)
        VALUES (?, ?, 10, 1, 100, 0) RETURNING id
        """,
        SECURITY,
        BLOCK);
    UUID snapshot =
        insertId(
            """
            INSERT INTO broker.ledger_snapshots
              (security_id, block_hash, block_number, ledger_version, total_supply, cumulative_burned)
            VALUES (?, ?, 10, 2, 99999999999999999999, 3) RETURNING id
            """,
            SECURITY,
            BLOCK);
    jdbc.update(
        """
        INSERT INTO broker.snapshot_balances
          (snapshot_id, account_id, chain_quantity, ledger_quantity, pending_db_delta)
        VALUES (?, ?, 9, 10, -1)
        """,
        snapshot,
        ACCOUNT);
    UUID otherAccount =
        insertId(
            """
            WITH new_investor AS (INSERT INTO broker.investors DEFAULT VALUES RETURNING id)
            INSERT INTO broker.securities_accounts (investor_id, institution_id)
            SELECT new_investor.id, institution_id FROM broker.securities_accounts CROSS JOIN new_investor WHERE securities_accounts.id = ?
            RETURNING id
            """,
            ACCOUNT);
    jdbc.update(
        """
        INSERT INTO broker.snapshot_balances
          (snapshot_id, account_id, chain_quantity, ledger_quantity, pending_db_delta)
        VALUES (?, ?, 12, 10, 2)
        """,
        snapshot,
        otherAccount);
    // when
    var scoped = queries.getLedgerSnapshot(SECURITY, BLOCK, ACCOUNT);
    var all = queries.getLedgerSnapshot(SECURITY, BLOCK, null);
    // then
    assertThat(all.balances()).hasSize(2);
    assertThat(all.pendingDbDelta()).isEqualTo("1");
    assertThat(scoped.totalSupply()).isEqualTo("99999999999999999999");
    assertThat(scoped.cumulativeBurned()).isEqualTo("3");
    assertThat(scoped.pendingDbDelta()).isEqualTo("-1");
    assertThat(scoped.balances())
        .singleElement()
        .satisfies(balance -> {
          assertThat(balance.accountId()).isEqualTo(ACCOUNT);
          assertThat(balance.chainQuantity()).isEqualTo("9");
          assertThat(balance.ledgerQuantity()).isEqualTo("10");
        });
  }

  @Test
  void 조회_대상이_없으면_404_형식이_틀리면_400을_반환한다() {
    // given
    given(rpc.chainId()).willReturn(11155111L);
    given(rpc.finalizedBlockNumber(BLOCK)).willReturn(BigInteger.TEN);
    // when
    var operation =
        assertThatExceptionOfType(BusinessException.class)
            .isThrownBy(() -> queries.getOperation(UUID.randomUUID()));
    var attempt =
        assertThatExceptionOfType(BusinessException.class)
            .isThrownBy(() -> queries.getTransactionAttempt(TX));
    var malformed =
        assertThatExceptionOfType(BusinessException.class)
            .isThrownBy(() -> queries.getTransactionAttempt("not-a-hash"));
    var snapshot =
        assertThatExceptionOfType(BusinessException.class)
            .isThrownBy(() -> queries.getLedgerSnapshot(SECURITY, BLOCK, null));
    // then
    operation.withMessage("COMMON-004");
    attempt.withMessage("COMMON-004");
    malformed.withMessage("COMMON-001");
    snapshot.satisfies(exception ->
        assertThat(exception.getErrorCode()).isEqualTo(BlockchainQueryErrorCode.NOT_FOUND));
  }

  @Test
  void 인증되지_않은_HTTP_호출에_내부_조회가_노출되지_않는다() throws Exception {
    // given
    var request = get("/api/v1/internal/blockchain/network-status");
    // when
    var result = mvc.perform(request);
    // then
    result.andExpect(status().isUnauthorized());
  }

  @Test
  void 증권사_직원_토큰으로도_내부_경로에_접근할_수_없다() throws Exception {
    // given
    var request =
        get("/api/v1/internal/blockchain/network-status")
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokens.issue(1L, "STAFF").value());
    // when
    var result = mvc.perform(request);
    // then
    result.andExpect(status().isForbidden());
  }

  private void seed() throws Exception {
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
  }

  private UUID insertId(String sql, Object... args) {
    return jdbc.queryForObject(sql, UUID.class, args);
  }
}
