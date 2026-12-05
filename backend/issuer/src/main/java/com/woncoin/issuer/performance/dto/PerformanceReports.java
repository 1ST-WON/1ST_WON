package com.woncoin.issuer.performance.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public record PerformanceReports(
    @NotNull List<@NotNull @Valid PerformanceReportResponse> items,
    @NotNull Integer page,
    @NotNull Integer size,
    @NotNull Long totalCount) {}
