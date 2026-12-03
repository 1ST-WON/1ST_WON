package com.woncoin.broker.trading.dto;

import com.woncoin.broker.global.web.StrictJsonString;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import tools.jackson.databind.annotation.JsonDeserialize;

public final class OrderApi {
  private OrderApi() {}

  public record Create(
      @NotNull UUID accountId,
      @NotNull UUID securityId,
      @NotNull Side side,
      @NotNull
          @Pattern(regexp = "[1-9][0-9]{0,77}")
          @JsonDeserialize(using = StrictJsonString.class)
          String quantity,
      @NotNull
          @Pattern(regexp = "[1-9][0-9]{0,18}")
          @JsonDeserialize(using = StrictJsonString.class)
          String limitPrice) {}

  public record Cancel(@NotNull @Min(0) Long expectedVersion) {}

  public record Cancellation(
      UUID cancellationId,
      OrderStatus status,
      String canceledQuantity,
      String pendingSettlementQuantity) {}

  public record InvestorOrder(
      UUID orderId,
      OrderStatus status,
      String filledQuantity,
      String remainingQuantity,
      String reservedQuantity,
      String reservedCash,
      long version) {}

  public record StaffOrder(
      UUID orderId,
      Side side,
      String quantity,
      String filledQuantity,
      String reservedQuantity,
      OrderStatus status) {}

  public enum Side {
    BUY,
    SELL
  }

  public enum OrderStatus {
    RECEIVED,
    ROUTING,
    OPEN,
    PARTIALLY_FILLED,
    FILLED,
    CANCEL_PENDING,
    CANCELLED,
    REJECTED
  }
}
