package com.woncoin.broker.issuanceapplication.dto;

import com.woncoin.common.validation.NoNullCharacter;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigInteger;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class IssuanceApplications {
  private IssuanceApplications() {}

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
      @NotNull UUID applicationId,
      @NotNull UUID reviewId,
      @NotNull UUID projectId,
      @NotNull UUID companyId,
      @NotNull @Pattern(regexp = "[0-9]{1,78}") String desiredQuantity,
      @NotNull @Pattern(regexp = "[0-9]{1,19}") String desiredUnitPrice) {
    private static final BigInteger MAX_QUANTITY =
        BigInteger.ONE.shiftLeft(256).subtract(BigInteger.ONE);

    @AssertTrue
    public boolean isQuantityAndPriceInRange() {
      return desiredQuantity != null
          && desiredQuantity.matches("[0-9]{1,78}")
          && desiredUnitPrice != null
          && desiredUnitPrice.matches("[0-9]{1,19}")
          && new BigInteger(desiredQuantity).signum() > 0
          && new BigInteger(desiredQuantity).compareTo(MAX_QUANTITY) <= 0
          && new BigInteger(desiredUnitPrice).signum() > 0;
    }
  }

  public record DecisionRequest(
      @NotNull Decision decision, @Size(max = 2000) @NoNullCharacter String reason) {
    @AssertTrue
    public boolean isReasonGivenWhenRejected() {
      return decision != Decision.REJECTED || (reason != null && !reason.isBlank());
    }
  }

  public record Item(UUID applicationId, UUID projectId, Status status) {}

  public record Page(List<Item> items, int page, int size, long totalCount) {}

  public record DecidedEvent(
      UUID applicationId, UUID projectId, Decision decision, String reason, Instant decidedAt) {}

  public record ContractRequest(
      @NotNull @Min(0) Integer termsVersion,
      @NotNull UUID contractDocumentId,
      @Size(max = 20000) @NoNullCharacter String terms) {}

  public record ContractResult(UUID contractId, String status, int version) {}
}
