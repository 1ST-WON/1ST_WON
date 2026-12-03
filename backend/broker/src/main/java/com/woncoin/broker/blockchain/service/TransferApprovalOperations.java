package com.woncoin.broker.blockchain.service;

import com.woncoin.broker.blockchain.dto.TransactionAttempt;
import com.woncoin.broker.blockchain.dto.TransactionAttempt.SubmissionStatus;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.Binding;
import java.math.BigInteger;
import java.util.Optional;
import java.util.UUID;

public class TransferApprovalOperations {

  private final ApprovalOrders orders;
  private final Allowances allowances;
  private final Approvals approvals;

  public TransferApprovalOperations(
      ApprovalOrders orders, Allowances allowances, Approvals approvals) {
    this.orders = orders;
    this.allowances = allowances;
    this.approvals = approvals;
  }

  public ApprovalResult request(UUID sellOrderId, BigInteger requiredAllowance) {
    ApprovalOrder order = orders.requireActiveSellOrder(sellOrderId);
    if (requiredAllowance.signum() <= 0
        || requiredAllowance.compareTo(order.reservedQuantity()) > 0) {
      return new ApprovalResult(Outcome.INVALID_QUANTITY, null);
    }
    if (allowances.read(order, null).compareTo(requiredAllowance) >= 0) {
      return new ApprovalResult(Outcome.ALREADY_SUFFICIENT, null);
    }
    UUID operationId = approvals.requestSellerApproval(order, requiredAllowance);
    return new ApprovalResult(Outcome.PENDING, operationId);
  }

  public Outcome checkResult(SubmittedApproval approval) {
    return approvals
        .findAttempt(approval.operationId())
        .map(attempt -> checkAttempt(approval, attempt))
        .orElse(Outcome.PENDING);
  }

  private Outcome checkAttempt(SubmittedApproval approval, TransactionAttempt attempt) {
    if (!approval.operationId().equals(attempt.operationId())) {
      return Outcome.EVIDENCE_MISMATCH;
    }
    if (attempt.submissionStatus() != SubmissionStatus.FINALIZED) {
      return switch (attempt.submissionStatus()) {
        case UNKNOWN -> Outcome.CHECK_EXISTING_ATTEMPT;
        case REJECTED, REVERTED -> Outcome.FAILED;
        default -> Outcome.PENDING;
      };
    }
    if (!Integer.valueOf(1).equals(attempt.receiptStatus())
        || attempt.blockHash() == null
        || !Long.toString(approval.order().chainId()).equals(attempt.chainId())
        || !approval.order().seller().address().equalsIgnoreCase(attempt.signerAddress())) {
      return Outcome.EVIDENCE_MISMATCH;
    }
    return allowances.read(approval.order(), attempt.blockHash()).compareTo(approval.quantity())
            >= 0
        ? Outcome.VERIFIED
        : Outcome.INSUFFICIENT_AT_CONFIRMATION;
  }

  public enum Outcome {
    INVALID_QUANTITY,
    ALREADY_SUFFICIENT,
    PENDING,
    CHECK_EXISTING_ATTEMPT,
    FAILED,
    EVIDENCE_MISMATCH,
    INSUFFICIENT_AT_CONFIRMATION,
    VERIFIED
  }

  public record ApprovalOrder(
      UUID sellOrderId,
      UUID securityId,
      long chainId,
      Binding seller,
      String tokenAddress,
      String settlementAddress,
      BigInteger reservedQuantity) {}

  public record ApprovalResult(Outcome outcome, UUID operationId) {}

  public record SubmittedApproval(UUID operationId, ApprovalOrder order, BigInteger quantity) {}

  @FunctionalInterface
  public interface ApprovalOrders {
    ApprovalOrder requireActiveSellOrder(UUID sellOrderId);
  }

  @FunctionalInterface
  public interface Allowances {
    BigInteger read(ApprovalOrder order, String blockHash);
  }

  public interface Approvals {
    // 같은 주문의 동일 승인 요청은 기존 작업을 반환하도록 등록과 중복 판정을 원자적으로 처리한다.
    UUID requestSellerApproval(ApprovalOrder order, BigInteger quantity);

    Optional<TransactionAttempt> findAttempt(UUID operationId);
  }
}
