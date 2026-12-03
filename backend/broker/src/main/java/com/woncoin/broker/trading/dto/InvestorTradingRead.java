package com.woncoin.broker.trading.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class InvestorTradingRead {
  private InvestorTradingRead() {}

  public record Cash(String availableAmount, String withdrawableAmount, String reservedAmount) {}

  public record Position(
      UUID securityId,
      String confirmedQuantity,
      String reservedQuantity,
      String availableQuantity,
      Instant asOf) {}

  public record Security(
      UUID securityId,
      TradingStatus tradingStatus,
      OrderConditions orderConditions,
      int feeRateBps) {}

  public record OrderConditions(String minimumQuantity, String minimumLimitPrice) {}

  public enum TradingStatus {
    NOT_OPEN,
    OPEN,
    SUSPENDED,
    CLOSED
  }

  public record Page<T>(List<T> items, int page, int size, long totalCount) {}
}
