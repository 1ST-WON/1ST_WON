package com.woncoin.broker.trading;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;

import com.woncoin.broker.blockchain.service.SettlementOperations;
import com.woncoin.broker.blockchain.service.SettlementOperations.ConfirmedTransfer;
import com.woncoin.broker.closeout.repository.CloseoutRepository;
import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.broker.trading.dto.ExecutionApi.Request;
import com.woncoin.broker.trading.dto.OrderApi.Cancel;
import com.woncoin.broker.trading.dto.OrderApi.Create;
import com.woncoin.broker.trading.dto.OrderApi.Side;
import com.woncoin.broker.trading.dto.ReconciliationApi.Case;
import com.woncoin.broker.trading.dto.ReconciliationApi.CaseStatus;
import com.woncoin.broker.trading.dto.ReconciliationApi.Retry;
import com.woncoin.broker.trading.repository.ExecutionRepository;
import com.woncoin.broker.trading.repository.ReconciliationRepository;
import com.woncoin.broker.trading.repository.TradeLedgerRepository;
import com.woncoin.broker.trading.service.ExecutionService;
import com.woncoin.broker.trading.service.OrderService;
import com.woncoin.broker.trading.service.TradeLedgerRetryWorker;
import com.woncoin.broker.trading.service.TradeReconciliationService;
import com.woncoin.common.exception.BusinessException;
import java.math.BigInteger;
import java.nio.file.Files;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.support.TransactionTemplate;

class TradeRecoveryIntegrationTest extends IntegrationTestSupport {
  private static final UUID SECURITY = id("010");
  private static final UUID SELLER = id("006");
  private static final UUID BUYER = id("020");
  private static final String TRADE = "RETRY-ROLLBACK";
  private static final String TX = "0x" + "4".repeat(64);
  private static final String BLOCK = "0x" + "5".repeat(64);

  @Autowired JdbcTemplate jdbc;
  @Autowired ExecutionService executions;
  @Autowired ReconciliationRepository cases;
  @Autowired TradeReconciliationService retries;
  @Autowired CloseoutRepository closeout;
  @Autowired ExecutionRepository executionRepository;
  @Autowired TransactionTemplate transaction;
  @Autowired OrderService orders;
  @MockitoSpyBean TradeLedgerRepository ledger;

  @Test
  void 동시_복구는_한_번만_접수되고_반영_도중_실패하면_전부_롤백한다() throws Exception {
    // given
    try {
      var fixture = seed();
      var settlements = mock(SettlementOperations.class);
      var proof = new ConfirmedTransfer(fixture.operation(), TX, BLOCK, 4, BigInteger.valueOf(3));
      given(settlements.confirmedTransfer(TRADE)).willReturn(Optional.of(proof));
      var worker = new TradeLedgerRetryWorker(settlements, cases, retries);
      var barrier = new CyclicBarrier(2);

      // when
      try (var pool = Executors.newFixedThreadPool(2)) {
        var first = pool.submit(concurrentRequest(fixture, barrier, "retry-1"));
        var second = pool.submit(concurrentRequest(fixture, barrier, "retry-2"));
        assertThat(first.get(10, TimeUnit.SECONDS)).isEqualTo(second.get(10, TimeUnit.SECONDS));
      }
      worker.poll();
      worker.poll();

      // then
      verify(ledger).moveCash(any());
      verify(ledger).moveRights(any(), eq(proof), eq(1L));
      verify(settlements).confirmedTransfer(TRADE);
      verifyNoMoreInteractions(settlements);
      assertThat(cases.find(fixture.caseId()).orElseThrow().status()).isEqualTo(CaseStatus.ON_HOLD);
      assertThat(
              jdbc.queryForList(
                  "SELECT action FROM broker.reconciliation_actions WHERE case_id=? ORDER BY action",
                  String.class,
                  fixture.caseId()))
          .containsExactly("RETRY_HELD", "RETRY_REQUESTED");
      assertThat(
              jdbc.queryForObject(
                  "SELECT count(*) FROM broker.integration_outboxes WHERE event_type='TRADE_LEDGER_RETRY' AND aggregate_id=?",
                  Long.class,
                  fixture.caseId().toString()))
          .isEqualTo(1L);
      assertThat(
              jdbc.queryForObject(
                  "SELECT concat(confirmed_amount,':',reserved_amount) FROM broker.cash_balances WHERE account_id=?",
                  String.class,
                  BUYER))
          .isEqualTo("5000:5000");
      assertThat(
              jdbc.queryForObject(
                  "SELECT count(*) FROM broker.cash_balances WHERE account_id=?",
                  Long.class,
                  SELLER))
          .isZero();
      assertThat(
              jdbc.queryForObject(
                  "SELECT count(*) FROM broker.cash_ledger_entries WHERE source_id=?",
                  Long.class,
                  fixture.execution()))
          .isZero();
      assertThat(
              jdbc.queryForObject(
                  "SELECT count(*) FROM broker.rights_ledger_entries WHERE operation_id=?",
                  Long.class,
                  fixture.operation()))
          .isZero();
      assertThat(
              jdbc.queryForObject(
                  "SELECT concat(confirmed_quantity,':',reserved_quantity) FROM broker.positions WHERE account_id=? AND security_id=?",
                  String.class,
                  SELLER,
                  SECURITY))
          .isEqualTo("5:5");
      assertThat(
              jdbc.queryForObject(
                  "SELECT count(*) FROM broker.positions WHERE account_id=? AND security_id=?",
                  Long.class,
                  BUYER,
                  SECURITY))
          .isZero();
      assertThat(
              jdbc.queryForObject(
                  "SELECT count(*) FROM broker.execution_reservations WHERE execution_id=? AND status='RESERVED'",
                  Long.class,
                  fixture.execution()))
          .isEqualTo(2L);
      assertThat(
              jdbc.queryForObject(
                  "SELECT status FROM broker.cash_settlements WHERE execution_id=?",
                  String.class,
                  fixture.execution()))
          .isEqualTo("RESERVED");
      assertThat(
              jdbc.queryForObject(
                  "SELECT ledger_version FROM broker.securities WHERE id=?", Long.class, SECURITY))
          .isZero();
      verifyConcurrentOrders();
      verifyCancellationRace(fixture);
      verifyCloseoutRace(fixture);
    } finally {
      clean();
    }
  }

  private void verifyConcurrentOrders() throws Exception {
    // given
    jdbc.update(
        """
        UPDATE broker.investors SET mts_user_id=930117,status='ACTIVE'
        WHERE id=(SELECT investor_id FROM broker.securities_accounts WHERE id=?)
        """,
        SELLER);
    jdbc.update(
        "UPDATE broker.positions SET confirmed_quantity=6 WHERE account_id=? AND security_id=?",
        SELLER,
        SECURITY);
    var input = new Create(SELLER, SECURITY, Side.SELL, "1", "900");
    var barrier = new CyclicBarrier(2);

    // when
    try (var pool = Executors.newFixedThreadPool(2)) {
      var first = pool.submit(() -> submitOrder(barrier, "competing-1", input));
      var second = pool.submit(() -> submitOrder(barrier, "competing-2", input));

      // then
      assertThat(
              java.util.List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS)))
          .containsExactlyInAnyOrder("OPEN", "TRADE-002");
      assertThat(
              jdbc.queryForObject(
                  "SELECT reserved_quantity::text FROM broker.positions WHERE account_id=? AND security_id=?",
                  String.class,
                  SELLER,
                  SECURITY))
          .isEqualTo("6");
    }
  }

  private String submitOrder(CyclicBarrier barrier, String key, Create input) throws Exception {
    barrier.await(5, TimeUnit.SECONDS);
    try {
      return orders.create(930117, key, input).status().name();
    } catch (BusinessException exception) {
      return exception.getErrorCode().getCode();
    }
  }

  private void verifyCancellationRace(Fixture fixture) throws Exception {
    // given
    Request prior = executionRepository.findInput(TRADE).orElseThrow();
    var order = orders.investorOrder(930117, prior.sellOrderId());
    Request competing =
        new Request(
            "CANCEL-RACE",
            SECURITY,
            prior.buyOrderId(),
            prior.sellOrderId(),
            "1",
            prior.price(),
            prior.executedAt());
    var canceled = new CountDownLatch(1);
    var incoming = new CountDownLatch(1);

    // when
    try (var pool = Executors.newFixedThreadPool(2)) {
      var cancel =
          pool.submit(() ->
              transaction.execute(ignored -> {
                var result =
                    orders.cancel(
                        930117, "race-cancel", order.orderId(), new Cancel(order.version()));
                canceled.countDown();
                await(incoming);
                return result;
              }));
      await(canceled);
      var fill =
          pool.submit(() -> {
            incoming.countDown();
            return executions.accept(fixture.staff(), "race-fill", competing);
          });

      // then
      var result = cancel.get(10, TimeUnit.SECONDS);
      assertThat(result.canceledQuantity()).isEqualTo("2");
      assertThat(result.pendingSettlementQuantity()).isEqualTo("3");
      assertThatThrownBy(() -> fill.get(10, TimeUnit.SECONDS))
          .cause()
          .isInstanceOf(BusinessException.class);
      assertThat(executionRepository.findInput(competing.tradeId())).isEmpty();
      assertThat(executions.requireReserved(TRADE).quantity()).isEqualTo(BigInteger.valueOf(3));
    }
  }

  private void verifyCloseoutRace(Fixture fixture) throws Exception {
    // given
    Request prior = executionRepository.findInput(TRADE).orElseThrow();
    Request arriving =
        new Request(
            "LATE-TRADE",
            SECURITY,
            prior.buyOrderId(),
            prior.sellOrderId(),
            "1",
            prior.price(),
            prior.executedAt());
    var acquired = new CountDownLatch(1);
    var arrivingAtBroker = new CountDownLatch(1);

    // when
    try (var pool = Executors.newFixedThreadPool(2)) {
      var closing =
          pool.submit(() ->
              transaction.execute(ignored -> {
                closeout.lock(SECURITY).orElseThrow();
                acquired.countDown();
                await(arrivingAtBroker);
                closeout.start(SECURITY);
                return closeout.blockers(SECURITY);
              }));
      await(acquired);
      var incoming =
          pool.submit(() -> {
            arrivingAtBroker.countDown();
            return executions.accept(fixture.staff(), "late", arriving);
          });

      // then
      assertThat(closing.get(10, TimeUnit.SECONDS)).contains("UNSETTLED_EXECUTIONS");
      assertThatThrownBy(() -> incoming.get(10, TimeUnit.SECONDS))
          .cause()
          .isInstanceOfSatisfying(
              BusinessException.class,
              error -> assertThat(error.getErrorCode().getCode()).isEqualTo("TRADE-004"));
      assertThat(executionRepository.findInput(arriving.tradeId())).isEmpty();
      assertThat(executions.accept(fixture.staff(), "existing", prior).tradeId()).isEqualTo(TRADE);
    }
  }

  private void await(CountDownLatch latch) {
    try {
      if (!latch.await(5, TimeUnit.SECONDS)) {
        throw new AssertionError("Concurrent transaction did not reach the expected step");
      }
    } catch (InterruptedException exception) {
      Thread.currentThread().interrupt();
      throw new AssertionError(exception);
    }
  }

  private Callable<Case> concurrentRequest(Fixture fixture, CyclicBarrier barrier, String key) {
    return () -> {
      barrier.await(5, TimeUnit.SECONDS);
      return retries.request(fixture.staff(), key, fixture.caseId(), new Retry("확정 체결 복구"));
    };
  }

  private Fixture seed() throws Exception {
    jdbc.execute(
        Files.readString(localSeedDir().resolve("broker_demo.sql"))
            .replace("92000000-", "94000000-")
            .replace("LOCAL-DEMO-92", "LOCAL-DEMO-94"));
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
    jdbc.update(
        "INSERT INTO broker.cash_balances(account_id,confirmed_amount,reserved_amount) VALUES (?,5000,5000)",
        BUYER);
    jdbc.update(
        "INSERT INTO broker.positions(account_id,security_id,confirmed_quantity,reserved_quantity) VALUES (?,?,5,5)",
        SELLER,
        SECURITY);
    UUID buy = order(BUYER, "BUY", "CASH", 0, 5000);
    UUID sell = order(SELLER, "SELL", "SECURITY", 5, 0);
    String staff =
        jdbc.queryForObject(
            "INSERT INTO broker.users(login_id,role,status) VALUES ('retry-test','STAFF','ACTIVE') RETURNING id::text",
            String.class);
    executions.accept(
        staff,
        "accept",
        new Request(TRADE, SECURITY, buy, sell, "3", "900", Instant.parse("2026-12-02T00:00:00Z")));
    UUID execution = executions.requireReserved(TRADE).executionId();
    UUID operation =
        insert(
            """
            INSERT INTO broker.chain_operations
                (security_id,business_id,operation_type,work_key,payload_hash,chain_id,phase,status)
            VALUES (?,?,'EXECUTION','0x'||repeat('4',64),'0x'||repeat('5',64),11155111,'TRANSFER','RECONCILING')
            RETURNING id
            """,
            SECURITY,
            execution);
    UUID step =
        insert(
            """
            INSERT INTO broker.chain_operation_steps(operation_id,step_type,sequence,status)
            VALUES (?,'TRANSFER',1,'COMPLETED') RETURNING id
            """,
            operation);
    jdbc.update(
        """
        INSERT INTO broker.chain_attempts
            (operation_id,chain_id,signer_address,nonce,tx_hash,submission_status,
             receipt_status,block_number,block_hash,step_id,signed_at,submitted_at,finalized_at)
        VALUES (?,11155111,'0x'||repeat('7',40),1,?,'FINALIZED',1,100,?,?,now(),now(),now())
        """,
        operation,
        TX,
        BLOCK,
        step);
    UUID snapshot =
        insert(
            """
            INSERT INTO broker.ledger_snapshots(security_id,block_hash,block_number,ledger_version,total_supply)
            VALUES (?,?,100,0,5) RETURNING id
            """,
            SECURITY,
            BLOCK);
    jdbc.update(
        """
        INSERT INTO broker.snapshot_balances(snapshot_id,account_id,chain_quantity,ledger_quantity,pending_db_delta)
        VALUES (?,?,1,5,-3),(?,?,4,0,3)
        """,
        snapshot,
        SELLER,
        snapshot,
        BUYER);
    UUID caseId =
        insert(
            """
            INSERT INTO broker.reconciliation_cases(operation_id,snapshot_id,status,difference_code,mismatch_details)
            VALUES (?,?,'RETRY_PENDING','BC-007','{}') RETURNING id
            """,
            operation,
            snapshot);
    return new Fixture(staff, execution, operation, caseId);
  }

  private UUID order(UUID account, String side, String asset, int quantity, int cash) {
    UUID order =
        insert(
            """
            INSERT INTO broker.trade_orders(account_id,security_id,side,quantity,limit_price,status)
            VALUES (?,?,?,5,900,'OPEN') RETURNING id
            """,
            account,
            SECURITY,
            side);
    jdbc.update(
        """
        INSERT INTO broker.order_reservations(order_id,asset_type,reserved_quantity,reserved_amount)
        VALUES (?,?,?,?)
        """,
        order,
        asset,
        quantity,
        cash);
    return order;
  }

  private UUID insert(String sql, Object... args) {
    return jdbc.queryForObject(sql, UUID.class, args);
  }

  private void clean() {
    ADMIN_JDBC.update(
        """
        DELETE FROM broker.integration_outboxes WHERE aggregate_id IN (
          SELECT c.id::text FROM broker.reconciliation_cases c
          JOIN broker.chain_operations o ON o.id=c.operation_id WHERE o.security_id=?)
        """,
        SECURITY);
    ADMIN_JDBC.update(
        """
        DELETE FROM broker.reconciliation_actions WHERE case_id IN (
          SELECT c.id FROM broker.reconciliation_cases c
          JOIN broker.chain_operations o ON o.id=c.operation_id WHERE o.security_id=?)
        """,
        SECURITY);
    ADMIN_JDBC.update(
        "DELETE FROM broker.reconciliation_cases WHERE operation_id IN (SELECT id FROM broker.chain_operations WHERE security_id=?)",
        SECURITY);
    ADMIN_JDBC.update("DELETE FROM broker.rights_ledger_entries WHERE security_id=?", SECURITY);
    ADMIN_JDBC.update(
        "DELETE FROM broker.snapshot_balances WHERE snapshot_id IN (SELECT id FROM broker.ledger_snapshots WHERE security_id=?)",
        SECURITY);
    ADMIN_JDBC.update("DELETE FROM broker.ledger_snapshots WHERE security_id=?", SECURITY);
    ADMIN_JDBC.update(
        "DELETE FROM broker.chain_attempts WHERE operation_id IN (SELECT id FROM broker.chain_operations WHERE security_id=?)",
        SECURITY);
    ADMIN_JDBC.update(
        "DELETE FROM broker.chain_operation_steps WHERE operation_id IN (SELECT id FROM broker.chain_operations WHERE security_id=?)",
        SECURITY);
    ADMIN_JDBC.update("DELETE FROM broker.chain_operations WHERE security_id=?", SECURITY);
    ADMIN_JDBC.update(
        "DELETE FROM broker.cash_ledger_entries WHERE source_id IN (SELECT id FROM broker.executions WHERE security_id=?)",
        SECURITY);
    ADMIN_JDBC.update(
        "DELETE FROM broker.cash_settlements WHERE execution_id IN (SELECT id FROM broker.executions WHERE security_id=?)",
        SECURITY);
    ADMIN_JDBC.update(
        "DELETE FROM broker.execution_reservations WHERE execution_id IN (SELECT id FROM broker.executions WHERE security_id=?)",
        SECURITY);
    ADMIN_JDBC.update("DELETE FROM broker.executions WHERE security_id=?", SECURITY);
    ADMIN_JDBC.update(
        "DELETE FROM broker.order_reservations WHERE order_id IN (SELECT id FROM broker.trade_orders WHERE security_id=?)",
        SECURITY);
    ADMIN_JDBC.update(
        "DELETE FROM broker.order_cancellations WHERE order_id IN (SELECT id FROM broker.trade_orders WHERE security_id=?)",
        SECURITY);
    ADMIN_JDBC.update("DELETE FROM broker.trade_orders WHERE security_id=?", SECURITY);
    ADMIN_JDBC.update("DELETE FROM broker.positions WHERE security_id=?", SECURITY);
    ADMIN_JDBC.update("DELETE FROM broker.cash_balances WHERE account_id IN (?,?)", SELLER, BUYER);
    ADMIN_JDBC.update("DELETE FROM broker.closeouts WHERE security_id=?", SECURITY);
    ADMIN_JDBC.update("DELETE FROM broker.securities WHERE id=?", SECURITY);
    ADMIN_JDBC.update("DELETE FROM broker.offerings WHERE id=?", id("009"));
    ADMIN_JDBC.update("DELETE FROM broker.issuance_applications WHERE id=?", id("008"));
    ADMIN_JDBC.update("DELETE FROM broker.project_reviews WHERE id=?", id("007"));
    ADMIN_JDBC.update("DELETE FROM broker.securities_accounts WHERE id IN (?,?)", SELLER, BUYER);
    ADMIN_JDBC.update("DELETE FROM broker.investors WHERE id=?", id("005"));
    ADMIN_JDBC.update("DELETE FROM broker.institutions WHERE id=?", id("004"));
    ADMIN_JDBC.update(
        """
        DELETE FROM broker.idempotency_records
        WHERE actor_id IN (SELECT id::text FROM broker.users WHERE login_id='retry-test')
          AND (route='/api/v1/executions' OR route LIKE '/api/v1/reconciliation-cases/%/retries')
        """);
    ADMIN_JDBC.update(
        "DELETE FROM broker.idempotency_records WHERE actor_id='mts:930117' AND route LIKE '/api/v1/internal/mts/orders%'");
    ADMIN_JDBC.update("DELETE FROM broker.users WHERE login_id='retry-test'");
  }

  private static UUID id(String suffix) {
    return UUID.fromString("94000000-0000-4000-8000-000000000" + suffix);
  }

  private record Fixture(String staff, UUID execution, UUID operation, UUID caseId) {}
}
