package com.woncoin.broker.trading.service;

import com.woncoin.broker.blockchain.service.SettlementOperations;
import com.woncoin.broker.blockchain.service.SettlementOperations.ConfirmedTransfer;
import com.woncoin.broker.blockchain.service.SettlementOperations.ReservedExecution;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.Outcome;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.VerifiedTransfer;
import com.woncoin.broker.blockchain.service.SettlementSubmission.PendingSettlement;
import com.woncoin.broker.blockchain.service.TradeSnapshotChain;
import com.woncoin.broker.trading.repository.ExecutionRepository;
import com.woncoin.common.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.dao.DataAccessException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "blockchain.dispatch.enabled", havingValue = "true")
@Slf4j
public class ExecutionSettlementWorker {
  private final ExecutionRepository executions;
  private final ExecutionService executionService;
  private final SettlementOperations settlements;
  private final TradeSnapshotChain chain;
  private final TradeSettlementBasis basis;
  private final TradeLedgerService ledger;

  @Scheduled(fixedDelayString = "${blockchain.dispatch.poll-delay}")
  @SchedulerLock(name = "broker-execution-settlement")
  public void poll() {
    for (String tradeId : executions.awaitingSettlement()) {
      try {
        settle(tradeId);
      } catch (BusinessException | DataAccessException | IllegalStateException failure) {
        log.warn("Settlement delayed for trade {}", tradeId);
      }
    }
  }

  private void settle(String tradeId) {
    ReservedExecution execution = executionService.requireReserved(tradeId);
    PendingSettlement pending = settlements.request(tradeId);
    executions.markProcessing(tradeId);
    var proof = settlements.confirmedTransfer(tradeId);
    if (proof.isEmpty()) {
      var result = settlements.checkResult(pending);
      switch (result) {
        case REVERTED -> executions.holdSettlement(tradeId, "BC-004");
        case REJECTED -> executions.holdSettlement(tradeId, "COMMON-007");
        case EVIDENCE_MISMATCH -> executions.holdSettlement(tradeId, "BC-006");
        default -> {}
      }
      return;
    }
    apply(execution, pending, proof.get());
  }

  private void apply(
      ReservedExecution execution, PendingSettlement pending, ConfirmedTransfer proof) {
    var block = chain.block(proof.blockHash());
    var confirmedBasis = basis.read(execution, pending.expected(), block);
    if (confirmedBasis.isEmpty()) {
      return;
    }
    var data = confirmedBasis.get();
    var onChain =
        chain.balances(block, pending.expected().tokenAddress(), data.wallets(), data.burned());
    var transfer = transfer(execution, proof, false);
    var snapshot = basis.capture(transfer, onChain, data.ledger());
    if (snapshot.outcome() == Outcome.INVESTIGATE) {
      executions.holdSettlement(execution.tradeId(), "BC-008");
    } else if (snapshot.outcome() == Outcome.READY_TO_APPLY) {
      try {
        ledger.apply(
            execution.tradeId(),
            proof,
            execution.securityId(),
            snapshot.snapshotId(),
            data.ledger().version());
      } catch (BusinessException | DataAccessException failure) {
        var captured = basis.capture(transfer(execution, proof, true), onChain, data.ledger());
        if (captured.outcome() == Outcome.RETRY_LEDGER_ONLY) {
          executions.holdSettlement(execution.tradeId(), "BC-007");
        }
      }
    }
  }

  private VerifiedTransfer transfer(
      ReservedExecution execution, ConfirmedTransfer proof, boolean failed) {
    return new VerifiedTransfer(
        proof.operationId(),
        execution.securityId(),
        proof.blockHash(),
        execution.sellerAccountId(),
        execution.buyerAccountId(),
        proof.quantity(),
        failed);
  }
}
