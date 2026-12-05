package com.woncoin.broker.projectreview.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.List;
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

  public record Review(UUID reviewId, UUID projectId, List<Document> documentRefs, Status status) {}

  public record Page(List<Review> items, int page, int size, long totalCount) {}
}
