package com.woncoin.mts.trading.dto;

import java.time.Instant;

public final class Executions {
  private Executions() {}

  public record Detail(
      String tradeId,
      String quantity,
      String price,
      Instant executedAt,
      String cashStatus,
      String rightsTransferStatus,
      String ledgerStatus) {}

  public enum Status {
    PENDING,
    PROCESSING,
    COMPLETED,
    FAILED,
    ON_HOLD
  }
}
