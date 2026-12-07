package com.woncoin.broker.trading;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.blockchain.service.SettlementOperations;
import com.woncoin.broker.blockchain.service.SettlementOperations.ConfirmedTransfer;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.ChainBalances;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.Binding;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.ExpectedSettlement;
import com.woncoin.broker.blockchain.service.SettlementSubmission.PendingSettlement;
import com.woncoin.broker.blockchain.service.TradeDispatchAdapter;
import com.woncoin.broker.blockchain.service.TradeSnapshotChain;
import com.woncoin.broker.blockchain.service.TradeSnapshotChain.FinalizedBlock;
import com.woncoin.broker.blockchain.service.TransferApprovalOperations;
import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.broker.trading.repository.ExecutionRepository;
import com.woncoin.broker.trading.repository.ReconciliationRepository;
import com.woncoin.broker.trading.service.ExecutionService;
import com.woncoin.broker.trading.service.ExecutionSettlementWorker;
import com.woncoin.broker.trading.service.TradeLedgerRetryWorker;
import com.woncoin.broker.trading.service.TradeLedgerService;
import com.woncoin.broker.trading.service.TradeReconciliationService;
import com.woncoin.broker.trading.service.TradeSettlementBasis;
import com.woncoin.broker.trading.service.TradeSettlementLookups;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.security.JwtTokenProvider;
import java.math.BigInteger;
import java.nio.file.Files;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@Transactional
@TestPropertySource(
    properties = "BLOCKCHAIN_OPERATOR_ADDRESS=0x0000000000000000000000000000000000000030")
class ExecutionIntegrationTest extends IntegrationTestSupport {
  private static final UUID SECURITY = UUID.fromString("92000000-0000-4000-8000-000000000010");
  private static final UUID SELLER = UUID.fromString("92000000-0000-4000-8000-000000000006");
  private static final UUID BUYER = UUID.fromString("92000000-0000-4000-8000-000000000020");

  @Autowired JdbcTemplate jdbc;
  @Autowired MockMvc mvc;
  @Autowired JwtTokenProvider tokens;
  @Autowired ExecutionService service;
  @Autowired ReconciliationRepository reconciliation;
  @Autowired TradeReconciliationService retries;
  @Autowired ExecutionRepository executionRepository;
  @Autowired TradeSettlementBasis basis;
  @Autowired TradeLedgerService ledger;
  @Autowired TradeDispatchAdapter dispatch;
  @Autowired TradeSettlementLookups lookups;
  @Autowired SettlementOperations settlements;

  @Test
  void 주문과_체결의_실제_주소를_조회하고_전송_작업을_재사용한다() throws Exception {
    // given
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    jdbc.update(
        "UPDATE broker.securities SET lifecycle_status='ISSUED',trading_status='OPEN' WHERE id=?",
        SECURITY);
    jdbc.update(
        "UPDATE broker.securities_accounts SET status='ACTIVE',trading_enabled=true WHERE id=?",
        SELLER);
    jdbc.update(
        """
        WITH new_investor AS (INSERT INTO broker.investors DEFAULT VALUES RETURNING id)
        INSERT INTO broker.securities_accounts(id,investor_id,institution_id,status,trading_enabled)
        SELECT ?,new_investor.id,institution_id,'ACTIVE',true FROM broker.securities_accounts CROSS JOIN new_investor WHERE securities_accounts.id=?
        """,
        BUYER,
        SELLER);
    UUID buy = order(BUYER, "BUY", "CASH", 0, 5000);
    UUID sell = order(SELLER, "SELL", "SECURITY", 5, 0);
    Binding seller = binding(SELLER, "0x" + "1".repeat(40));
    Binding buyer = binding(BUYER, "0x" + "2".repeat(40));
    String token = "0x" + "3".repeat(40);
    String settlement = "0x" + "4".repeat(40);
    String block = "0x" + "5".repeat(64);
    jdbc.update(
        """
        INSERT INTO broker.contract_registrations
          (security_id,chain_id,contract_type,contract_address,abi_version,status,verified_block_hash,verified_at)
        VALUES (?,11155111,'TOKEN',?,'4.1.3','VERIFIED',?,now()),
               (?,11155111,'TRADE_SETTLEMENT',?,'4.1.3','VERIFIED',?,now())
        """,
        SECURITY,
        token,
        block,
        SECURITY,
        settlement,
        block);
    String input =
        """
        {"tradeId":"LOOKUP","securityId":"%s","buyOrderId":"%s","sellOrderId":"%s",
         "quantity":"3","price":"900","executedAt":"2026-12-02T00:00:00Z"}
        """
            .formatted(SECURITY, buy, sell);
    Long staff =
        jdbc.queryForObject(
            """
            INSERT INTO broker.users(login_id,role,status) VALUES ('lookup-test','STAFF','ACTIVE') RETURNING id
            """,
            Long.class);
    var approvals =
        new TransferApprovalOperations(lookups, (order, hash) -> BigInteger.ZERO, dispatch);

    // when
    mvc.perform(post("/api/v1/executions").contentType(MediaType.APPLICATION_JSON).content(input))
        .andExpect(status().isUnauthorized());
    assertThatThrownBy(() -> settlements.request("LOOKUP")).isInstanceOf(BusinessException.class);
    mvc.perform(
            post("/api/v1/executions")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokens.issue(staff, "STAFF").value())
                .header("Idempotency-Key", "lookup")
                .contentType(MediaType.APPLICATION_JSON)
                .content(input))
        .andExpect(status().isAccepted());
    jdbc.update(
        "UPDATE broker.cash_settlements SET status='FAILED' WHERE execution_id=(SELECT id FROM broker.executions WHERE trade_id='LOOKUP')");
    assertThatThrownBy(() -> settlements.request("LOOKUP")).isInstanceOf(BusinessException.class);
    jdbc.update(
        "UPDATE broker.cash_settlements SET status='RESERVED' WHERE execution_id=(SELECT id FROM broker.executions WHERE trade_id='LOOKUP')");
    var approval = approvals.request(sell, BigInteger.TWO);
    var pending = settlements.request("LOOKUP");

    // then
    mvc.perform(get("/api/v1/executions")).andExpect(status().isUnauthorized());
    mvc.perform(
            get("/api/v1/executions")
                .param("orderId", sell.toString())
                .param("tradeId", "LOOKUP")
                .header(
                    HttpHeaders.AUTHORIZATION, "Bearer " + tokens.issue(staff, "STAFF").value()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalCount").value(1))
        .andExpect(jsonPath("$.items[0].tradeId").value("LOOKUP"))
        .andExpect(jsonPath("$.items[0].quantity").value("3"))
        .andExpect(jsonPath("$.items[0].price").value("900"))
        .andExpect(jsonPath("$.items[0].grossAmount").value("2700"))
        .andExpect(jsonPath("$.items[0].sellAccountId").value(SELLER.toString()))
        .andExpect(jsonPath("$.items[0].operationId").value(pending.operationId().toString()));
    mvc.perform(
            get("/api/v1/orders/{id}", sell)
                .header(
                    HttpHeaders.AUTHORIZATION, "Bearer " + tokens.issue(staff, "STAFF").value()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.securityId").value(SECURITY.toString()))
        .andExpect(jsonPath("$.accountId").value(SELLER.toString()))
        .andExpect(jsonPath("$.remainingQuantity").value("2"));
    mvc.perform(
            get("/api/v1/orders")
                .param("orderId", sell.toString())
                .param("side", "SELL")
                .param("from", "2020-01-01T00:00:00Z")
                .header(
                    HttpHeaders.AUTHORIZATION, "Bearer " + tokens.issue(staff, "STAFF").value()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalCount").value(1))
        .andExpect(jsonPath("$.items[0].orderId").value(sell.toString()));
    mvc.perform(
            get("/api/v1/securities")
                .param("tradingStatus", "OPEN")
                .header(
                    HttpHeaders.AUTHORIZATION, "Bearer " + tokens.issue(staff, "STAFF").value()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].securityId").value(SECURITY.toString()))
        .andExpect(jsonPath("$.items[0]._links.suspend").exists());
    assertThat(approval.operationId()).isNotNull();
    assertThat(approvals.request(sell, BigInteger.TWO)).isEqualTo(approval);
    assertThat(settlements.request("LOOKUP")).isEqualTo(pending);
    assertThat(pending.expected())
        .isEqualTo(
            new ExpectedSettlement(
                "0x0000000000000000000000000000000000000030",
                token,
                settlement,
                seller,
                buyer,
                BigInteger.valueOf(3)));
    jdbc.update("UPDATE broker.trade_orders SET status='CANCELLED' WHERE id=?", sell);
    assertThatThrownBy(() -> approvals.request(sell, BigInteger.TWO))
        .isInstanceOf(BusinessException.class);
    jdbc.update(
        "UPDATE broker.wallet_bindings SET status='REVOKED', valid_to=now() WHERE id=?",
        buyer.id());
    var execution = service.requireReserved("LOOKUP");
    assertThatThrownBy(() -> lookups.resolve(execution)).isInstanceOf(BusinessException.class);
    jdbc.update(
        "UPDATE broker.wallet_bindings SET status='ACTIVE', valid_to=NULL WHERE id=?", buyer.id());
    jdbc.update(
        "UPDATE broker.contract_registrations SET status='PENDING' WHERE security_id=? AND contract_type='TOKEN'",
        SECURITY);
    assertThatThrownBy(() -> lookups.resolve(execution)).isInstanceOf(BusinessException.class);
    assertThat(
            jdbc.queryForObject(
                """
                SELECT count(*) FROM broker.chain_operations WHERE security_id=?
                  AND operation_type IN ('SELL_ORDER_APPROVAL','EXECUTION')
                """,
                Long.class,
                SECURITY))
        .isEqualTo(2);
  }

  @Test
  void 직원이_체결을_한_번_접수하고_상태와_확정_권리를_조회한다() throws Exception {
    // given
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    jdbc.update(
        "UPDATE broker.securities SET lifecycle_status='ISSUED',trading_status='OPEN' WHERE id=?",
        SECURITY);
    jdbc.update(
        "UPDATE broker.securities_accounts SET status='ACTIVE',trading_enabled=true WHERE id=?",
        SELLER);
    jdbc.update(
        """
        WITH new_investor AS (INSERT INTO broker.investors DEFAULT VALUES RETURNING id)
        INSERT INTO broker.securities_accounts(id,investor_id,institution_id,status,trading_enabled)
        SELECT ?,new_investor.id,institution_id,'ACTIVE',true FROM broker.securities_accounts CROSS JOIN new_investor WHERE securities_accounts.id=?
        """,
        BUYER,
        SELLER);
    UUID buy = order(BUYER, "BUY", "CASH", 0, 5000);
    UUID sell = order(SELLER, "SELL", "SECURITY", 5, 0);
    jdbc.update(
        "INSERT INTO broker.positions (account_id,security_id,confirmed_quantity,reserved_quantity) VALUES (?,?,5,5)",
        SELLER,
        SECURITY);
    UUID operation =
        jdbc.queryForObject(
            """
            INSERT INTO broker.chain_operations(security_id,operation_type,business_id,work_key,payload_hash,chain_id)
            VALUES (?,'INITIAL_ISSUANCE',gen_random_uuid(),'0x'||repeat('a',64),'0x'||repeat('b',64),11155111)
            RETURNING id
            """,
            UUID.class,
            SECURITY);
    jdbc.update(
        """
        INSERT INTO broker.rights_ledger_entries
          (account_id,security_id,operation_id,tx_hash,log_index,signed_quantity,ledger_version,entry_type)
        VALUES (?,?,?,'0x'||repeat('c',64),0,5,1,'ISSUE')
        """,
        SELLER,
        SECURITY,
        operation);
    Long staff =
        jdbc.queryForObject(
            "INSERT INTO broker.users(login_id,role,status) VALUES ('execution-test','STAFF','ACTIVE') RETURNING id",
            Long.class);
    String authorization = "Bearer " + tokens.issue(staff, "STAFF").value();
    String input =
        """
        {"tradeId":"T1","securityId":"%s","buyOrderId":"%s","sellOrderId":"%s",
         "quantity":"3","price":"900","executedAt":"2026-12-02T00:00:00Z"}
        """
            .formatted(SECURITY, buy, sell);

    // when
    mvc.perform(post("/api/v1/executions").contentType(MediaType.APPLICATION_JSON).content(input))
        .andExpect(status().isUnauthorized());
    mvc.perform(
            post("/api/v1/executions")
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .header("Idempotency-Key", "first")
                .contentType(MediaType.APPLICATION_JSON)
                .content(input))
        .andExpect(status().isAccepted())
        .andExpect(header().string(HttpHeaders.LOCATION, "/api/v1/executions/T1"))
        .andExpect(jsonPath("$.cashStatus").value("RESERVED"));
    mvc.perform(
            post("/api/v1/executions")
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .header("Idempotency-Key", "duplicate")
                .contentType(MediaType.APPLICATION_JSON)
                .content(input))
        .andExpect(status().isAccepted());

    // then
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.executions WHERE trade_id='T1'", Long.class))
        .isEqualTo(1);
    assertThat(
            jdbc.queryForList(
                """
                SELECT concat(reserved_quantity,':',reserved_amount) FROM broker.execution_reservations r
                JOIN broker.executions e ON e.id=r.execution_id WHERE e.trade_id='T1'
                """,
                String.class))
        .containsExactlyInAnyOrder("3:0", "0:2705");
    mvc.perform(get("/api/v1/executions/T1").header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.ledgerStatus").value("PENDING"));
    mvc.perform(
            get("/api/v1/securities/{id}/positions", SECURITY)
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .param("accountId", SELLER.toString()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].confirmedQuantity").value("5"))
        .andExpect(jsonPath("$.items[0].reservedQuantity").value("5"));
    mvc.perform(
            get("/api/v1/securities/{id}/rights-events", SECURITY)
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .param("eventType", "ISSUE"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].signedQuantityDelta").value("5"));
    var reserved = service.requireReserved("T1");
    assertThat(reserved.quantity()).isEqualTo(BigInteger.valueOf(3));
    assertThat(reserved.sellerAccountId()).isEqualTo(SELLER);
    assertThat(reserved.buyerAccountId()).isEqualTo(BUYER);
    retryConfirmedTrade(authorization, reserved.executionId());
    completeNormally(authorization, input);
    jdbc.update(
        "UPDATE broker.securities SET lifecycle_status='CLOSING',trading_status='CLOSED' WHERE id=?",
        SECURITY);
    mvc.perform(
            post("/api/v1/executions")
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .header("Idempotency-Key", "repeat-after-close")
                .contentType(MediaType.APPLICATION_JSON)
                .content(input))
        .andExpect(status().isAccepted())
        .andExpect(jsonPath("$.status").value("COMPLETED"));
    mvc.perform(
            post("/api/v1/executions")
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .header("Idempotency-Key", "new-after-close")
                .contentType(MediaType.APPLICATION_JSON)
                .content(input.replace("\"T1\"", "\"T3\"")))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.code").value("TRADE-004"));
    mvc.perform(
            post("/api/v1/executions")
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .header("Idempotency-Key", "conflict")
                .contentType(MediaType.APPLICATION_JSON)
                .content(input.replace("\"quantity\":\"3\"", "\"quantity\":\"2\"")))
        .andExpect(status().isConflict());
  }

  private void retryConfirmedTrade(String authorization, UUID execution) throws Exception {
    // given
    String txHash = "0x" + "d".repeat(64);
    String blockHash = "0x" + "e".repeat(64);
    jdbc.update(
        "INSERT INTO broker.cash_balances(account_id,confirmed_amount,reserved_amount) VALUES (?,5000,5000)",
        BUYER);
    UUID operation =
        jdbc.queryForObject(
            """
            INSERT INTO broker.chain_operations
                (security_id,business_id,operation_type,work_key,payload_hash,chain_id,phase,status)
            VALUES (?,?,'EXECUTION','0x'||repeat('2',64),'0x'||repeat('3',64),11155111,'TRANSFER','RECONCILING')
            RETURNING id
            """,
            UUID.class,
            SECURITY,
            execution);
    UUID step =
        jdbc.queryForObject(
            """
            INSERT INTO broker.chain_operation_steps(operation_id,step_type,sequence,status)
            VALUES (?,'TRANSFER',1,'COMPLETED') RETURNING id
            """,
            UUID.class,
            operation);
    jdbc.update(
        """
        INSERT INTO broker.chain_attempts
            (operation_id,chain_id,signer_address,nonce,tx_hash,submission_status,
             receipt_status,block_number,block_hash,step_id,signed_at,submitted_at,finalized_at)
        VALUES (?,11155111,'0x'||repeat('1',40),1,?,'FINALIZED',1,100,?,?,now(),now(),now())
        """,
        operation,
        txHash,
        blockHash,
        step);
    UUID snapshot =
        jdbc.queryForObject(
            """
            INSERT INTO broker.ledger_snapshots(security_id,block_hash,block_number,ledger_version,total_supply)
                VALUES (?,?,100,1,5) RETURNING id
            """,
            UUID.class,
            SECURITY,
            blockHash);
    jdbc.update(
        """
        INSERT INTO broker.snapshot_balances(snapshot_id,account_id,chain_quantity,ledger_quantity,pending_db_delta)
        VALUES (?,?,2,5,-3),(?,?,3,0,3)
        """,
        snapshot,
        SELLER,
        snapshot,
        BUYER);
    UUID caseId =
        jdbc.queryForObject(
            """
            INSERT INTO broker.reconciliation_cases(operation_id,snapshot_id,status,difference_code,mismatch_details)
            VALUES (?,?,'RETRY_PENDING','BC-007','{}') RETURNING id
            """,
            UUID.class,
            operation,
            snapshot);
    var settlements = mock(SettlementOperations.class);
    given(settlements.confirmedTransfer("T1"))
        .willReturn(
            Optional.of(
                new ConfirmedTransfer(operation, txHash, blockHash, 4, BigInteger.valueOf(3))));
    var worker = new TradeLedgerRetryWorker(settlements, reconciliation, retries);

    // when
    mvc.perform(
            get("/api/v1/reconciliation-cases")
                .param("status", "RETRY_PENDING")
                .param("txHash", txHash)
                .header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].caseId").value(caseId.toString()));
    mvc.perform(
            get("/api/v1/reconciliation-cases/{id}", caseId)
                .header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.differenceCode").value("BC-007"))
        .andExpect(jsonPath("$._links.retry").exists());
    for (String key : new String[] {"retry-first", "retry-duplicate"}) {
      mvc.perform(
              post("/api/v1/reconciliation-cases/{id}/retries", caseId)
                  .header(HttpHeaders.AUTHORIZATION, authorization)
                  .header("Idempotency-Key", key)
                  .contentType(MediaType.APPLICATION_JSON)
                  .content("{\"reason\":\"확정 증빙 확인 후 복구\"}"))
          .andExpect(status().isAccepted())
          .andExpect(jsonPath("$.action").value("RETRY_REQUESTED"));
    }
    worker.poll();
    worker.poll();

    // then
    assertThat(reconciliation.find(caseId).orElseThrow().status().name()).isEqualTo("RESOLVED");
    mvc.perform(
            get("/api/v1/reconciliation-cases/{id}", caseId)
                .header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("RESOLVED"))
        .andExpect(jsonPath("$._links.retry").doesNotExist());
    assertThat(
            jdbc.queryForList(
                "SELECT action FROM broker.reconciliation_actions WHERE case_id=? ORDER BY action",
                String.class,
                caseId))
        .containsExactly("RETRY_APPLIED", "RETRY_REQUESTED");
    assertThat(
            jdbc.queryForObject(
                "SELECT confirmed_amount FROM broker.cash_balances WHERE account_id=?",
                Long.class,
                BUYER))
        .isEqualTo(2295);
    assertThat(
            jdbc.queryForList(
                "SELECT signed_quantity FROM broker.rights_ledger_entries WHERE operation_id=?",
                Long.class,
                operation))
        .containsExactlyInAnyOrder(-3L, 3L);
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.execution_reservations WHERE execution_id=? AND status='CONSUMED'",
                Long.class,
                execution))
        .isEqualTo(2);
    verify(settlements).confirmedTransfer("T1");
    verifyNoMoreInteractions(settlements);
  }

  private void completeNormally(String authorization, String firstInput) throws Exception {
    // given
    String tradeId = "T2";
    String input =
        firstInput.replace("\"T1\"", "\"T2\"").replace("\"quantity\":\"3\"", "\"quantity\":\"2\"");
    mvc.perform(
            post("/api/v1/executions")
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .header("Idempotency-Key", "normal-settlement")
                .contentType(MediaType.APPLICATION_JSON)
                .content(input))
        .andExpect(status().isAccepted());
    var execution = service.requireReserved(tradeId);
    var seller = binding(SELLER, "0x" + "1".repeat(40));
    var buyer = binding(BUYER, "0x" + "2".repeat(40));
    String token = "0x" + "3".repeat(40);
    String operator = "0x" + "4".repeat(40);
    var expected =
        new ExpectedSettlement(
            operator, token, "0x" + "5".repeat(40), seller, buyer, execution.quantity());
    String hash = "0x" + "6".repeat(64);
    String blockHash = "0x" + "7".repeat(64);
    var block = new FinalizedBlock(blockHash, 101, Instant.parse("2026-12-02T00:00:00Z"));
    var settlements = mock(SettlementOperations.class);
    var chain = mock(TradeSnapshotChain.class);
    given(settlements.request(tradeId))
        .willAnswer(ignored -> dispatch.registerOnce(execution, expected));
    given(settlements.confirmedTransfer(tradeId)).willReturn(Optional.empty());
    given(settlements.checkResult(any())).willReturn(SettlementOperations.Outcome.WAITING);
    var worker =
        new ExecutionSettlementWorker(
            executionRepository, service, settlements, chain, basis, ledger);

    // when
    worker.poll();
    PendingSettlement pending = dispatch.findByTradeId(tradeId).orElseThrow();
    UUID step =
        jdbc.queryForObject(
            "SELECT id FROM broker.chain_operation_steps WHERE operation_id=? AND step_type='TRANSFER'",
            UUID.class,
            pending.operationId());
    jdbc.update(
        """
        INSERT INTO broker.chain_attempts
            (operation_id,chain_id,signer_address,nonce,tx_hash,submission_status,
             receipt_status,block_number,block_hash,step_id,signed_at,submitted_at,finalized_at)
        VALUES (?,11155111,?,2,?,'FINALIZED',1,101,?,?,now(),now(),now())
        """,
        pending.operationId(),
        operator,
        hash,
        blockHash,
        step);
    given(settlements.confirmedTransfer(tradeId))
        .willReturn(
            Optional.of(
                new ConfirmedTransfer(
                    pending.operationId(), hash, blockHash, 9, execution.quantity())));
    given(chain.block(blockHash)).willReturn(block);
    given(
            chain.balances(
                block,
                token,
                Map.of(SELLER, seller.address(), BUYER, buyer.address()),
                BigInteger.ZERO))
        .willReturn(
            new ChainBalances(
                blockHash,
                101,
                BigInteger.valueOf(5),
                BigInteger.ZERO,
                Map.of(SELLER, BigInteger.ZERO, BUYER, BigInteger.valueOf(5))));
    worker.poll();
    worker.poll();

    // then
    jdbc.update(
        """
        UPDATE broker.investors SET mts_user_id=117,status='ACTIVE' WHERE id=(
          SELECT investor_id FROM broker.securities_accounts WHERE id=?)
        """,
        SELLER);
    var investor = service.investorExecution(117, tradeId);
    assertThat(investor.cashStatus()).isEqualTo("SETTLED");
    assertThat(investor.rightsTransferStatus()).isEqualTo("FINALIZED");
    assertThat(investor.ledgerStatus()).isEqualTo("APPLIED");
    mvc.perform(
            get("/api/v1/executions/{tradeId}", tradeId)
                .header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("COMPLETED"))
        .andExpect(jsonPath("$.chainStatus").value("FINALIZED"))
        .andExpect(jsonPath("$.cashStatus").value("SETTLED"))
        .andExpect(jsonPath("$.ledgerStatus").value("APPLIED"));
    assertThat(
            jdbc.queryForList(
                "SELECT signed_quantity FROM broker.rights_ledger_entries WHERE operation_id=?",
                Long.class,
                pending.operationId()))
        .containsExactlyInAnyOrder(-2L, 2L);
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.reconciliation_cases WHERE operation_id=?",
                Long.class,
                pending.operationId()))
        .isZero();
    assertThat(
            jdbc.queryForObject(
                "SELECT concat(confirmed_amount,':',reserved_amount) FROM broker.cash_balances WHERE account_id=?",
                String.class,
                BUYER))
        .isEqualTo("492:0");
  }

  private Binding binding(UUID account, String address) {
    UUID id =
        jdbc.queryForObject(
            """
            INSERT INTO broker.wallet_bindings(account_id,chain_id,wallet_address,valid_from)
            VALUES (?,11155111,?,'2026-12-01T00:00:00Z') RETURNING id
            """,
            UUID.class,
            account,
            address);
    return new Binding(id, address);
  }

  private UUID order(UUID account, String side, String asset, int quantity, int amount) {
    UUID id =
        jdbc.queryForObject(
            """
            INSERT INTO broker.trade_orders(account_id,security_id,side,quantity,limit_price,status)
            VALUES (?,?,?,5,900,'OPEN') RETURNING id
            """,
            UUID.class,
            account,
            SECURITY,
            side);
    jdbc.update(
        """
        INSERT INTO broker.order_reservations(order_id,asset_type,reserved_quantity,reserved_amount)
        VALUES (?,?,?,?)
        """,
        id,
        asset,
        quantity,
        amount);
    return id;
  }
}
