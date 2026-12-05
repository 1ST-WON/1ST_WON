package com.woncoin.broker.issuerreport.dto;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.time.Instant;
import java.time.LocalDate;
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
      long version,
      UUID payoutRequestId) {}

  public record Distributions(List<Distribution> items, int page, int size, long totalCount) {}

  public record Round(UUID roundId, String status, long version) {}

  // terms는 Broker 계약 테이블에 조건 본문 컬럼이 없어 지금은 null이다. terms_ref는 내부 키라 내보내지 않는다.
  public record Contract(
      UUID contractId, int version, String terms, String status, Instant acceptedAt) {}

  // 칸 경계와 누적값은 공모 시작일 기준으로 Broker가 정한다. 투자자 ID는 고유 투자자를 세는 데만 쓰고 내보내지 않는다.
  public record SubscriptionTrend(Instant opensAt, List<TrendPoint> items) {}

  public record PerformanceReport(UUID reportId, String reviewStatus, String reason) {}

  public record PerformanceReports(
      List<PerformanceReport> items, int page, int size, long totalCount) {}

  public record InvestorDay(LocalDate day, UUID investor, BigInteger quantity, BigDecimal amount) {}

  public record TrendPoint(Instant bucketAt, String cumulativeQuantity, String cumulativeAmount) {}
}
