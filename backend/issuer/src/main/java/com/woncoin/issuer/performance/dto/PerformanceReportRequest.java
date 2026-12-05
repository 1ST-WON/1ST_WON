package com.woncoin.issuer.performance.dto;

import com.woncoin.common.validation.NoNullCharacter;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;

// 증빙 목록 규칙은 심사 요청(CEO-006)과 같다. 기간 순서는 DB CHECK(period_end >= period_start)와 맞춘다.
public record PerformanceReportRequest(
    @NotNull LocalDate periodStart,
    @NotNull LocalDate periodEnd,
    @NotNull @Size(min = 1, max = 100) List<@NotNull UUID> documentIds,
    @NotBlank @Size(max = 2000) @NoNullCharacter String summary) {

  @AssertTrue
  public boolean isPeriodOrdered() {
    return periodStart == null || periodEnd == null || !periodEnd.isBefore(periodStart);
  }

  @AssertTrue
  public boolean isDocumentIdsUnique() {
    return documentIds == null || new HashSet<>(documentIds).size() == documentIds.size();
  }
}
