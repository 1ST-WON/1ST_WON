package com.woncoin.broker.blockchain.dto;

import java.util.List;
import java.util.UUID;

public record OperationStatus(
    UUID operationId,
    String phase,
    ChainStatus chainStatus,
    List<Step> steps,
    List<TransactionAttempt> attempts,
    List<EventEvidence> evidence,
    String failureCode) {

  public enum ChainStatus {
    PENDING,
    SUBMITTED,
    MINED,
    FINALIZED,
    REVERTED,
    UNKNOWN
  }

  public record Step(UUID stepId, String stepType, int sequence, String status) {}

  public record EventEvidence(
      UUID attemptId,
      String txHash,
      int logIndex,
      String emitterAddress,
      String eventSignature,
      String blockHash,
      String status) {}
}
