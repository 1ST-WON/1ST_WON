package com.woncoin.broker.distribution.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

public final class DistributionPayments {
  private DistributionPayments() {}

  public enum RoundStatus {
    PENDING,
    CALCULATED,
    CONFIRMED,
    PAYING,
    COMPLETED,
    ON_HOLD
  }

  public enum LineStatus {
    PENDING,
    PAID,
    ZERO_AMOUNT,
    FAILED
  }

  public record Confirm(@NotNull JsonNode expectedVersion) {
    @AssertTrue
    @JsonIgnore
    public boolean isVersionValid() {
      return expectedVersion != null
          && expectedVersion.isIntegralNumber()
          && expectedVersion.canConvertToLong()
          && expectedVersion.asLong() >= 0;
    }

    public long version() {
      return expectedVersion.asLong();
    }
  }

  public record Execute(@NotNull UUID payoutRequestId) {}

  public record Requested(
      @NotNull UUID payoutRequestId,
      @NotNull UUID roundId,
      @NotNull UUID projectId,
      @NotNull @Min(0) Long expectedVersion,
      @NotNull UUID requestedBy) {}

  public record Confirmed(UUID roundId, RoundStatus status, long version, Instant confirmedAt) {}

  public record Round(
      UUID roundId,
      UUID securityId,
      UUID companyId,
      String productName,
      String companyName,
      RoundStatus status,
      long version,
      Instant recordAt,
      Instant confirmedAt,
      UUID payoutRequestId,
      long recipientCount,
      String totalPayableAmount,
      String totalPaidAmount,
      String outstandingAmount) {}

  public record Counts(long total, long calculated, long confirmed, long completed) {}

  public record Page(List<Round> items, int page, int size, long totalCount, Counts counts) {}

  public record Filter(RoundStatus status, String productName, LocalDate confirmedDate) {}

  public record History(String action, Instant at) {}

  public record Detail(
      @JsonUnwrapped Round round,
      long rightsHolderCount,
      String eligibleQuantity,
      String distributableAmount,
      String issuerAmount,
      List<History> history) {
    @JsonProperty("_links")
    public Map<String, String> links() {
      String base = "/api/v1/distributions/" + round.roundId();
      if (round.status() == RoundStatus.CALCULATED) {
        return Map.of("confirm", base + "/confirmations");
      }
      if (round.status() == RoundStatus.CONFIRMED
          && round.payoutRequestId() != null
          && round.recipientCount() > 0) {
        return Map.of("pay", base + "/payments");
      }
      return Map.of();
    }
  }

  public record Line(
      UUID accountId,
      String eligibleQuantity,
      String payableAmount,
      String paidAmount,
      LineStatus status,
      String paymentReference) {}

  public record Result(
      UUID roundId, RoundStatus status, String totalPaidAmount, List<Line> lines) {}
}
