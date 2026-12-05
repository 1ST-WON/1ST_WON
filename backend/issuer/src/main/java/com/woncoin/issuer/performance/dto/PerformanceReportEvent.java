package com.woncoin.issuer.performance.dto;

import com.woncoin.issuer.project.dto.ProjectReviewEvent;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

// Broker는 reportId를 자기 실적 보고서 ID로 그대로 저장한다. 증빙은 심사 요청 편지와 같은 모양이다.
public record PerformanceReportEvent(
    String reportId,
    String projectId,
    String companyId,
    String securityId,
    LocalDate periodStart,
    LocalDate periodEnd,
    String summary,
    Instant submittedAt,
    List<ProjectReviewEvent.Document> documents) {}
