package com.woncoin.issuer.project.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;

// 증빙 종류 제한은 아직 없다(02 임시 규칙). 1개 이상, 같은 ID는 한 번만.
public record ReviewRequest(@NotNull @Size(min = 1, max = 100) List<@NotNull UUID> documentIds) {

  @AssertTrue
  public boolean isDocumentIdsUnique() {
    return documentIds == null || new HashSet<>(documentIds).size() == documentIds.size();
  }
}
