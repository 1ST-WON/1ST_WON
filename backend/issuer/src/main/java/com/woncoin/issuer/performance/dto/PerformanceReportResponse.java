package com.woncoin.issuer.performance.dto;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

// 제출 응답(202)은 항상 SUBMITTED·null이다. 같은 모양으로 Broker 검토 결과 목록(CEO-022)의 항목도 받는다.
public record PerformanceReportResponse(
    @NotNull UUID reportId, @NotNull String reviewStatus, String reason) {}
