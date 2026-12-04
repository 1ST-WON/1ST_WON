package com.woncoin.broker.issuerreport.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class IssuerReports {
  private IssuerReports() {}

  public record Allocation(
      String status, String allocatedTotal, String validPaidQuantity, String failureReason) {}

  public record Issuance(String issuanceStatus, String issuedQuantity, Instant reconciledAt) {}

  public record Funding(
      String raisedAmount,
      String feeAmount,
      String payableAmount,
      String paidAmount,
      String status) {}

  public record Rights(
      UUID securityId,
      String lifecycleStatus,
      String outstandingQuantity,
      long holderCount,
      Instant confirmedAt) {}

  public enum EventType {
    ISSUE,
    TRANSFER,
    BURN
  }

  public record Event(EventType eventType, String aggregateQuantity, Instant recordedAt) {}

  public record Events(List<Event> items, int page, int size, long totalCount) {}

  public record Trading(long tradeCount, String tradedQuantity, String confirmedQuantity) {}

  public record Closeout(
      String status,
      String outstandingQuantity,
      String extinguishedQuantity,
      Instant reconciledAt) {}

  public record Review(UUID reviewId, String status, String reason, Instant decidedAt) {}

  public record Reviews(List<Review> items, int page, int size, long totalCount) {}

  public record Valuation(UUID valuationId, String estimatedValue, String status, String summary) {}

  public record Valuations(List<Valuation> items, int page, int size, long totalCount) {}

  public record Offering(
      UUID offeringId,
      String status,
      String unitPrice,
      String targetQuantity,
      Instant opensAt,
      Instant closesAt,
      String subscribedQuantity,
      long enrollmentCount) {}

  public record Distribution(
      UUID roundId,
      String status,
      Instant recordAt,
      String totalPayableAmount,
      String paidAmount,
      UUID payoutRequestId) {}

  public record Distributions(List<Distribution> items, int page, int size, long totalCount) {}
}
