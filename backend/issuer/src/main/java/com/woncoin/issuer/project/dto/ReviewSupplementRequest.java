package com.woncoin.issuer.project.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;

public record ReviewSupplementRequest(
    @NotNull UUID reviewId, @NotNull @Size(min = 1, max = 100) List<@NotNull UUID> documentIds) {

  @AssertTrue
  public boolean isDocumentIdsUnique() {
    return documentIds == null || new HashSet<>(documentIds).size() == documentIds.size();
  }
}
