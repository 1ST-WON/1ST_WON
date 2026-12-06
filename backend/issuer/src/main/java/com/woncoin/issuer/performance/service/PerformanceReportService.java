package com.woncoin.issuer.performance.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.idempotency.IdempotencyService;
import com.woncoin.common.integration.OutboxWriter;
import com.woncoin.issuer.global.client.BrokerIssuerReportClient;
import com.woncoin.issuer.global.outbox.IssuerEventTypes;
import com.woncoin.issuer.global.paging.PageCondition;
import com.woncoin.issuer.performance.dto.PerformanceReportEvent;
import com.woncoin.issuer.performance.dto.PerformanceReportRequest;
import com.woncoin.issuer.performance.dto.PerformanceReportResponse;
import com.woncoin.issuer.performance.dto.PerformanceReports;
import com.woncoin.issuer.performance.repository.PerformanceReportRepository;
import com.woncoin.issuer.project.dto.ProjectReviewEvent;
import com.woncoin.issuer.project.entity.Project;
import com.woncoin.issuer.project.entity.ProjectDocument;
import com.woncoin.issuer.project.repository.ProjectDocumentRepository;
import com.woncoin.issuer.project.service.ProjectMembershipService;
import com.woncoin.issuer.report.dto.BrokerPageQuery;
import com.woncoin.issuer.report.service.ReportAccessService;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// 실적 제출은 Issuer DB의 종목 연결(security_id)만 보고 받는다. 검토 결과의 원본은 Broker라 조회는 Broker 내부 API로 읽는다.
@Service
@RequiredArgsConstructor
public class PerformanceReportService {

  private static final String ROUTE = "/api/v1/projects/{id}/performance-reports";
  private static final String SUBMITTED = "SUBMITTED";

  private final ProjectMembershipService membership;
  private final ProjectDocumentRepository projectDocumentRepository;
  private final PerformanceReportRepository performanceReportRepository;
  private final IdempotencyService idempotencyService;
  private final OutboxWriter outboxWriter;
  private final ReportAccessService access;
  private final BrokerIssuerReportClient broker;
  private final Clock clock;

  @Transactional
  public PerformanceReportResponse submit(
      long userId, String key, UUID projectId, PerformanceReportRequest request) {
    UUID companyId = membership.lockMemberProject(userId, projectId);
    return idempotencyService.execute(
        String.valueOf(userId),
        ROUTE,
        key,
        Map.of("projectId", projectId, "request", request),
        HttpStatus.ACCEPTED,
        PerformanceReportResponse.class,
        () -> record(projectId, companyId, request));
  }

  public PerformanceReports list(long userId, UUID projectId, PageCondition page) {
    access.requireActiveUser(userId);
    access.requireProject(userId, projectId);
    return broker.report(
        "projects",
        projectId,
        "performance-reports",
        projectId,
        BrokerPageQuery.of(page),
        PerformanceReports.class);
  }

  private PerformanceReportResponse record(
      UUID projectId, UUID companyId, PerformanceReportRequest request) {
    Project project = membership.lockProject(projectId);
    if (!project.hasIssuedSecurity()) {
      throw new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION);
    }
    List<ProjectReviewEvent.Document> documents = documentsOf(projectId, request.documentIds());
    UUID reportId = UUID.randomUUID();
    Instant submittedAt = clock.instant();
    performanceReportRepository.insert(
        reportId,
        projectId,
        request.periodStart(),
        request.periodEnd(),
        request.summary(),
        submittedAt,
        request.documentIds());
    outboxWriter.append(
        IssuerEventTypes.PERFORMANCE_REPORT_SUBMITTED,
        projectId.toString(),
        new PerformanceReportEvent(
            reportId.toString(),
            projectId.toString(),
            companyId.toString(),
            project.getSecurityId().toString(),
            request.periodStart(),
            request.periodEnd(),
            request.summary(),
            submittedAt,
            documents));
    return new PerformanceReportResponse(reportId, SUBMITTED, null);
  }

  // 남의 사업 증빙과 없는 증빙을 구분하지 않고 같은 422로 거절한다(CEO-006과 같은 규칙).
  private List<ProjectReviewEvent.Document> documentsOf(UUID projectId, List<UUID> documentIds) {
    Map<UUID, ProjectDocument> found =
        projectDocumentRepository.findAllByProjectIdAndIdIn(projectId, documentIds).stream()
            .collect(Collectors.toMap(ProjectDocument::getId, Function.identity()));
    if (found.size() != documentIds.size()) {
      throw new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION);
    }
    return documentIds.stream()
        .map(found::get)
        .map(document ->
            new ProjectReviewEvent.Document(
                document.getId().toString(),
                document.getDocumentType(),
                document.getVersion(),
                document.getObjectRef(),
                document.getChecksum()))
        .toList();
  }
}
