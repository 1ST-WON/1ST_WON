package com.woncoin.broker.performancereview.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.woncoin.broker.projectreview.dto.ProjectReviews.Document;
import com.woncoin.common.validation.NoNullCharacter;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class PerformanceReviews {
  private PerformanceReviews() {}

  public enum Status {
    SUBMITTED,
    UNDER_REVIEW,
    APPROVED,
    REJECTED
  }

  public enum Decision {
    APPROVED,
    REJECTED
  }

  public record Submitted(
      @NotNull UUID reportId,
      @NotNull UUID projectId,
      @NotNull UUID companyId,
      @NotNull UUID securityId,
      @NotNull LocalDate periodStart,
      @NotNull LocalDate periodEnd,
      @NotBlank @Size(max = 2000) @NoNullCharacter String summary,
      @NotNull Instant submittedAt,
      @NotNull @Size(min = 1, max = 100) List<@NotNull @Valid Document> documents) {
    @AssertTrue
    public boolean isPeriodOrdered() {
      return periodStart == null || periodEnd == null || !periodEnd.isBefore(periodStart);
    }
  }

  public record DecisionRequest(
      @NotNull Decision decision, @Size(max = 2000) @NoNullCharacter String reason) {
    @AssertTrue
    public boolean isReasonGivenWhenRejected() {
      return decision != Decision.REJECTED || (reason != null && !reason.isBlank());
    }
  }

  public record Item(
      UUID reportId,
      UUID projectId,
      UUID companyId,
      UUID securityId,
      Status reviewStatus,
      LocalDate periodStart,
      LocalDate periodEnd,
      Instant submittedAt,
      Instant decidedAt,
      String reason,
      String productName) {}

  public record Detail(
      @JsonUnwrapped Item report,
      String summary,
      List<UUID> documentIds,
      @JsonIgnore boolean distributionCreated) {
    @JsonProperty("_links")
    public Map<String, String> links() {
      if (report.reviewStatus() == Status.SUBMITTED
          || report.reviewStatus() == Status.UNDER_REVIEW) {
        return Map.of("decide", "/api/v1/performance-reports/" + report.reportId() + "/decisions");
      }
      if (report.reviewStatus() == Status.APPROVED
          && report.securityId() != null
          && !distributionCreated) {
        return Map.of(
            "calculate", "/api/v1/securities/" + report.securityId() + "/distribution-rounds");
      }
      return Map.of();
    }
  }

  public record Page(List<Item> items, int page, int size, long totalCount) {}

  public record Decided(UUID reportId, Status status) {}
}
