package com.woncoin.broker.blockchain.dto;

public record NetworkStatus(
    String chainId,
    String latestBlock,
    String finalizedBlock,
    boolean writeEnabled,
    OperatorFeeStatus operatorFeeStatus) {

  public enum OperatorFeeStatus {
    SUFFICIENT,
    INSUFFICIENT
  }
}
