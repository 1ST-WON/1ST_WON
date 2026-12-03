package com.woncoin.broker.blockchain.service;

import com.woncoin.broker.blockchain.dto.TransactionAttempt;
import com.woncoin.broker.blockchain.service.SettlementEvidenceVerifier.DecodedEvent;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.ExpectedSettlement;
import com.woncoin.broker.blockchain.service.SettlementSubmission.PendingSettlement;
import java.math.BigInteger;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public class SettlementOperations {

  private final ReservedExecutions executions;
  private final SettlementTargets targets;
  private final Operations operations;
  private final SettlementEvidenceVerifier verifier;

  public SettlementOperations(
      ReservedExecutions executions,
      SettlementTargets targets,
      Operations operations,
      SettlementEvidenceVerifier verifier) {
    this.executions = executions;
    this.targets = targets;
    this.operations = operations;
    this.verifier = verifier;
  }

  public PendingSettlement request(String tradeId) {
    return operations
        .findByTradeId(tradeId)
        .orElseGet(() -> {
          ReservedExecution execution = executions.requireReserved(tradeId);
          return operations.registerOnce(execution, targets.resolve(execution));
        });
  }

  public Outcome checkResult(PendingSettlement pending) {
    return operations
        .findSettlementAttempt(pending.operationId())
        .map(attempt -> checkAttempt(pending, attempt))
        .orElse(Outcome.WAITING);
  }

  private Outcome checkAttempt(PendingSettlement pending, TransactionAttempt attempt) {
    if (!pending.operationId().equals(attempt.operationId())) {
      return Outcome.EVIDENCE_MISMATCH;
    }
    return switch (attempt.submissionStatus()) {
      case UNKNOWN -> Outcome.CHECK_EXISTING_ATTEMPT;
      case REVERTED -> Outcome.REVERTED;
      case REJECTED -> Outcome.REJECTED;
      case FINALIZED -> verifyFinalized(pending, attempt);
      default -> Outcome.WAITING;
    };
  }

  private Outcome verifyFinalized(PendingSettlement pending, TransactionAttempt attempt) {
    var expected = pending.expected();
    if (!expected.operatorAddress().equalsIgnoreCase(attempt.signerAddress())) {
      return Outcome.EVIDENCE_MISMATCH;
    }
    var evidence =
        new SettlementEvidenceVerifier.ExpectedSettlement(
            attempt.txHash(),
            attempt.blockHash(),
            expected.settlementAddress(),
            expected.tokenAddress(),
            pending.workKey(),
            expected.seller().address(),
            expected.buyer().address(),
            expected.quantity());
    return verifier.matches(evidence, attempt, operations.findDecodedEvents(attempt))
        ? Outcome.VERIFIED
        : Outcome.EVIDENCE_MISMATCH;
  }

  public enum Outcome {
    WAITING,
    CHECK_EXISTING_ATTEMPT,
    REJECTED,
    REVERTED,
    EVIDENCE_MISMATCH,
    VERIFIED
  }

  public record ReservedExecution(
      UUID executionId,
      String tradeId,
      UUID securityId,
      UUID sellerAccountId,
      UUID buyerAccountId,
      BigInteger quantity) {}

  @FunctionalInterface
  public interface ReservedExecutions {
    ReservedExecution requireReserved(String tradeId);
  }

  @FunctionalInterface
  public interface SettlementTargets {
    ExpectedSettlement resolve(ReservedExecution execution);
  }

  public interface Operations {
    Optional<PendingSettlement> findByTradeId(String tradeId);

    // 동시 요청에서도 최초 작업과 작업 키를 공유하도록 등록과 중복 판정을 한 트랜잭션에서 처리한다.
    PendingSettlement registerOnce(ReservedExecution execution, ExpectedSettlement expected);

    Optional<TransactionAttempt> findSettlementAttempt(UUID operationId);

    List<DecodedEvent> findDecodedEvents(TransactionAttempt attempt);
  }
}
