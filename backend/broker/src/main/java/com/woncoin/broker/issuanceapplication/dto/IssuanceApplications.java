package com.woncoin.broker.issuanceapplication.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.woncoin.broker.global.web.ProjectNames;
import com.woncoin.common.validation.NoNullCharacter;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigInteger;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class IssuanceApplications {
  private IssuanceApplications() {}

  public enum Status {
    SUBMITTED,
    UNDER_REVIEW,
    APPROVED,
    REJECTED,
    CANCELLED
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
      @NotNull @Pattern(regexp = "[0-9]{1,19}") String desiredUnitPrice,
      Instant desiredOpensAt,
      Instant desiredClosesAt,
      @Min(1) @Max(10000) Integer desiredMinSuccessRateBps,
      @NoNullCharacter String applicationReason) {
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

    @AssertTrue
    public boolean isPreferredOfferingValid() {
      if (desiredOpensAt == null
          && desiredClosesAt == null
          && desiredMinSuccessRateBps == null
          && applicationReason == null) {
        return true;
      }
      return desiredOpensAt != null
          && desiredClosesAt != null
          && desiredOpensAt.isBefore(desiredClosesAt)
          && desiredMinSuccessRateBps != null
          && applicationReason != null
          && !applicationReason.isBlank()
          && applicationReason.strip().length() <= 2000;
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

  public record ListItem(
      UUID applicationId,
      UUID projectId,
      Status status,
      UUID offeringId,
      String offeringTitle,
      Instant requestedAt,
      ContractListSummary currentContract) {}

  public record ContractListSummary(UUID contractId, String status, Instant acceptedAt) {}

  public record Detail(
      UUID applicationId,
      UUID projectId,
      UUID reviewId,
      Status status,
      UUID offeringId,
      String desiredQuantity,
      String desiredUnitPrice,
      Instant requestedAt,
      Instant decidedAt,
      String decisionReason,
      Instant desiredOpensAt,
      Instant desiredClosesAt,
      Integer desiredMinSuccessRateBps,
      String applicationReason) {}

  public record DetailView(
      @JsonUnwrapped Detail detail,
      @JsonInclude(JsonInclude.Include.NON_NULL) ProjectSummary project) {}

  public record ProjectSummary(
      UUID companyId,
      String companyName,
      String name,
      String summary,
      String fundingPurpose,
      String businessCost) {}

  public record ContractDocument(UUID contractDocumentId) {}

  public record ContractVersion(
      UUID contractId,
      String status,
      int version,
      Instant acceptedAt,
      boolean pdfAvailable,
      String terms) {}

  public record Contracts(
      List<ContractVersion> items, @JsonProperty("_links") ContractActions links) {}

  @JsonInclude(JsonInclude.Include.NON_NULL)
  public record ContractActions(Action upload, Action propose, Action createOffering) {}

  public record Action(String method, String href) {}

  public record Page(
      List<ListItem> items,
      int page,
      int size,
      long totalCount,
      @JsonInclude(JsonInclude.Include.NON_NULL) Map<UUID, ProjectNames> projectNames) {}

  public record DecidedEvent(
      UUID applicationId, UUID projectId, Status decision, String reason, Instant decidedAt) {}

  public record ContractAccepted(
      @NotNull UUID contractId,
      @NotNull UUID projectId,
      @NotNull @Min(0) Integer version,
      @NotNull @Pattern(regexp = "[1-9][0-9]{0,18}") String acceptedBy,
      @NotNull Instant acceptedAt) {}

  public record ContractRejected(
      @NotNull UUID contractId,
      @NotNull UUID projectId,
      @NotNull @Min(0) Integer version,
      @NotNull @Pattern(regexp = "[1-9][0-9]{0,18}") String rejectedBy,
      @NotNull Instant rejectedAt,
      @Size(max = 500) @NoNullCharacter String reason) {}

  public record ContractRequest(
      @NotNull @Min(0) Integer termsVersion,
      @NotNull UUID contractDocumentId,
      @Size(max = 20000) @NoNullCharacter String terms) {}

  public record ContractResult(UUID contractId, String status, int version) {}
}
