package com.woncoin.issuer.report.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

// Broker 응답을 그대로 받아 돌려주는 계약이다. @NotNull은 Broker 응답 검사에 쓰이고, 기본형 대신 박싱 타입이라 빠진 숫자 필드가 0으로 바뀌지 않는다.
public final class IssuerReports {
  private IssuerReports() {}

  public record Allocation(
      @NotNull String status,
      @NotNull String allocatedTotal,
      @NotNull String validPaidQuantity,
      String failureReason) {}

  public record Issuance(
      @NotNull String issuanceStatus, @NotNull String issuedQuantity, Instant reconciledAt) {}

  public record Funding(
      @NotNull String raisedAmount,
      @NotNull String feeAmount,
      @NotNull String payableAmount,
      @NotNull String paidAmount,
      @NotNull String status) {}

  public record Rights(
      @NotNull UUID securityId,
      @NotNull String lifecycleStatus,
      @NotNull String outstandingQuantity,
      @NotNull Long holderCount,
      Instant confirmedAt) {}

  public enum EventType {
    ISSUE,
    TRANSFER,
    BURN
  }

  public record Event(
      @NotNull EventType eventType,
      @NotNull String aggregateQuantity,
      @NotNull Instant recordedAt) {}

  public record Events(
      @NotNull List<@NotNull @Valid Event> items,
      @NotNull Integer page,
      @NotNull Integer size,
      @NotNull Long totalCount) {}

  public record Trading(
      @NotNull Long tradeCount,
      @NotNull String tradedQuantity,
      @NotNull String confirmedQuantity) {}

  public record Closeout(
      @NotNull String status,
      @NotNull String outstandingQuantity,
      @NotNull String extinguishedQuantity,
      Instant reconciledAt) {}

  public record Review(
      @NotNull UUID reviewId, @NotNull String status, String reason, Instant decidedAt) {}

  public record Reviews(
      @NotNull List<@NotNull @Valid Review> items,
      @NotNull Integer page,
      @NotNull Integer size,
      @NotNull Long totalCount) {}

  public record Valuation(
      @NotNull UUID valuationId,
      @NotNull String estimatedValue,
      @NotNull String status,
      @NotNull String summary) {}

  public record Valuations(
      @NotNull List<@NotNull @Valid Valuation> items,
      @NotNull Integer page,
      @NotNull Integer size,
      @NotNull Long totalCount) {}

  public record Offering(
      @NotNull UUID offeringId,
      @NotNull String status,
      @NotNull String unitPrice,
      @NotNull String targetQuantity,
      Instant opensAt,
      Instant closesAt,
      @NotNull String subscribedQuantity,
      @NotNull Long enrollmentCount) {}

  public record Distribution(
      @NotNull UUID roundId,
      @NotNull String status,
      @NotNull Instant recordAt,
      @NotNull String totalPayableAmount,
      @NotNull String paidAmount,
      @NotNull Long version,
      UUID payoutRequestId) {}

  public record Distributions(
      @NotNull List<@NotNull @Valid Distribution> items,
      @NotNull Integer page,
      @NotNull Integer size,
      @NotNull Long totalCount) {}
}
