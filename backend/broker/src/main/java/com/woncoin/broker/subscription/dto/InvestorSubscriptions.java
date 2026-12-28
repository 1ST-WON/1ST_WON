package com.woncoin.broker.subscription.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class InvestorSubscriptions {
  private InvestorSubscriptions() {}

  public record Apply(
      @NotNull UUID accountId,
      @NotNull @Pattern(regexp = "[1-9][0-9]{0,77}") String quantity,
      @NotNull UUID acknowledgmentId) {}

  public record Applied(
      UUID subscriptionId, String status, String quantity, String requiredMargin) {}

  public record Subscription(
      UUID subscriptionId,
      UUID offeringId,
      String offeringTitle,
      String quantity,
      String allocatedQuantity,
      String paymentStatus,
      String refundAmount,
      String status) {}

  public record Extinguishment(
      UUID securityId, String extinguishedQuantity, Instant extinguishedAt, String status) {}

  public record Page<T>(List<T> items, int page, int size, long totalCount) {}

  public enum Status {
    RECEIVED,
    VALID,
    INVALID,
    ALLOCATED,
    NOT_ALLOCATED,
    COMPLETED,
    CANCELLED
  }
}
