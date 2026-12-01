package com.woncoin.broker.blockchain.dto;

import java.time.Instant;
import java.util.UUID;

public record TransactionAttempt(
    UUID operationId,
    UUID attemptId,
    UUID stepId,
    String chainId,
    String nonce,
    String signerAddress,
    String txHash,
    SubmissionStatus submissionStatus,
    Instant submittedAt,
    Integer receiptStatus,
    String blockNumber,
    String blockHash,
    String failureCode) {

  public enum SubmissionStatus {
    CREATED,
    SIGNED,
    SUBMITTED,
    MINED,
    FINALIZED,
    REVERTED,
    UNKNOWN,
    REPLACED,
    REJECTED
  }
}
