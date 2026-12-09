package com.woncoin.broker.projectreview.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.woncoin.broker.global.web.ProjectNames;
import com.woncoin.common.validation.NoNullCharacter;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class ProjectReviews {
  private ProjectReviews() {}

  public enum Status {
    RECEIVED,
    UNDER_REVIEW,
    SUPPLEMENT_REQUIRED,
    APPROVED,
    REJECTED
  }

  public enum DocumentType {
    BUSINESS_PLAN,
    COST_ESTIMATE,
    CONTRACT,
    OTHER
  }

  public record Submitted(
      @NotNull UUID reviewId,
      @NotNull UUID projectId,
      @NotNull UUID companyId,
      @NotEmpty List<@NotNull @Valid Document> documents) {}

  public record Document(
      @NotNull UUID documentId,
      @NotNull DocumentType documentType,
      @NotNull @Min(0) Integer version,
      @NotNull
          @Pattern(
              regexp =
                  "project-documents/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\\.(?:pdf|jpg|png)")
          String objectRef,
      @NotNull @Pattern(regexp = "[0-9a-f]{64}") String checksum) {}

  public record Review(
      UUID reviewId,
      UUID projectId,
      List<Document> documentRefs,
      Status status,
      Instant receivedAt) {}

  public record ReviewDetail(
      @JsonUnwrapped Review review,
      List<ReviewAction> history,
      @JsonInclude(JsonInclude.Include.NON_NULL) ProjectInfo project,
      @JsonProperty("_links") @JsonInclude(JsonInclude.Include.NON_NULL) ReviewLinks links) {}

  public record ProjectInfo(
      String name, String summary, String fundingPurpose, String businessCost) {}

  public record RiskDiagnosis(Integer riskPercent, List<String> reasons, List<String> followUps) {}

  public record ReviewAction(String action, String reason, Instant at) {}

  public record ReviewLinks(DecisionLink decide) {}

  public record DecisionLink(String method, String href) {}

  public record Page(
      List<Review> items,
      int page,
      int size,
      long totalCount,
      @JsonInclude(JsonInclude.Include.NON_NULL) Map<UUID, ProjectNames> projectNames) {}

  public record SupplementRequest(
      @NotEmpty @Size(max = 4) List<@NotNull DocumentType> missingDocumentTypes,
      @NotBlank @Size(max = 2000) @NoNullCharacter String reason) {}

  public record ReviewUpdate(UUID reviewId, Status status, Instant decidedAt) {}

  public enum Decision {
    APPROVED,
    REJECTED
  }

  public record DecisionRequest(
      @NotNull Decision decision, @Size(max = 2000) @NoNullCharacter String reason) {
    @AssertTrue
    public boolean isReasonGivenWhenRejected() {
      return decision != Decision.REJECTED || (reason != null && !reason.isBlank());
    }
  }

  public record StatusChanged(
      UUID reviewId,
      UUID projectId,
      long sequence,
      Status status,
      String reason,
      Instant changedAt) {}
}
