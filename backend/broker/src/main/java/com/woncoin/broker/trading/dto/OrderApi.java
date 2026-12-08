package com.woncoin.broker.trading.dto;

import com.woncoin.broker.global.web.StrictJsonString;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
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
      String limitPrice,
      String estimatedFee,
      long version) {}

  public record StaffFilter(
      UUID securityId,
      OrderStatus status,
      UUID orderId,
      Side side,
      @Size(max = 100) String securityCode,
      @Size(max = 200) String productName,
      Instant from,
      Instant until,
      @Min(0) Integer page,
      @Min(1) @Max(100) Integer size) {
    public StaffFilter {
      page = page == null ? 0 : page;
      size = size == null ? 20 : size;
    }
  }

  public record StaffOrder(
      UUID orderId,
      Side side,
      String quantity,
      String filledQuantity,
      String reservedQuantity,
      OrderStatus status,
      UUID securityId,
      String securityCode,
      String productName,
      UUID accountId,
      String limitPrice,
      String remainingQuantity,
      String canceledQuantity,
      Instant createdAt) {}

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
