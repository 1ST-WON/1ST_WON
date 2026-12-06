package com.woncoin.broker.company.dto;

import com.woncoin.common.validation.NoNullCharacter;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class CompanyReviews {
  private CompanyReviews() {}

  public enum Status {
    PENDING,
    APPROVED,
    REJECTED
  }

  public enum Decision {
    APPROVED,
    REJECTED
  }

  public record CompanyState(
      @NotNull UUID companyId, @NotNull Status status, @NotNull Instant updatedAt, String name) {
    public CompanyState(UUID companyId, Status status, Instant updatedAt) {
      this(companyId, status, updatedAt, null);
    }
  }

  public record CompanyStates(
      @NotNull List<@NotNull @Valid CompanyState> items, int page, int size, long totalCount) {}

  public record Item(
      UUID companyId, Status status, Instant requestedAt, Instant decidedAt, String name) {}

  public record Page(List<Item> items, int page, int size, long totalCount) {}

  public record Accepted(UUID companyId, Decision decision, Instant decidedAt) {}

  public record DecisionRequest(
      @NotNull Decision decision,
      @NotNull Instant requestedAt,
      @Size(max = 2000) @NoNullCharacter String reason) {
    @AssertTrue
    public boolean isReasonGivenWhenRejected() {
      return decision != Decision.REJECTED || (reason != null && !reason.isBlank());
    }
  }

  public record DecisionEvent(
      UUID companyId, Decision decision, String reason, Instant decidedAt, Instant requestedAt) {}
}
