package com.woncoin.broker.issuerreport.controller;

import com.woncoin.broker.issuanceapplication.controller.ContractDocumentController;
import com.woncoin.broker.issuanceapplication.service.ContractDocumentService;
import com.woncoin.broker.issuerreport.dto.IssuerReports.*;
import com.woncoin.broker.issuerreport.dto.ReportPageCondition;
import com.woncoin.broker.issuerreport.service.IssuerReportService;
import java.time.Instant;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.WebDataBinder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.support.ExtendedServletRequestDataBinder;

@RestController
@RequestMapping("/api/v1/internal/issuer")
@RequiredArgsConstructor
public class IssuerReportController {
  private final IssuerReportService reports;
  private final ContractDocumentService contractDocuments;

  @InitBinder
  void canonicalUuidOnly(WebDataBinder binder) {
    binder.registerCustomEditor(UUID.class, new StrictUuidEditor());
  }

  // @ModelAttribute는 같은 이름의 헤더와 !·_ 접두사 파라미터도 바인딩한다. 페이지 조건은 그 이름의 쿼리 파라미터에서만 받는다.
  @InitBinder("reportPageCondition")
  void queryParametersOnly(WebDataBinder binder) {
    ((ExtendedServletRequestDataBinder) binder).setHeaderPredicate(name -> false);
    binder.setFieldDefaultPrefix(null);
    binder.setFieldMarkerPrefix(null);
  }

  @GetMapping("/offerings/{id}/project")
  public ProjectScope offeringProject(@PathVariable UUID id) {
    return new ProjectScope(reports.offeringProject(id));
  }

  @GetMapping("/securities/{id}/project")
  public ProjectScope securityProject(@PathVariable UUID id) {
    return new ProjectScope(reports.securityProject(id));
  }

  @GetMapping("/contracts/{id}/project")
  public ProjectScope contractProject(@PathVariable UUID id) {
    return new ProjectScope(reports.contractProject(id));
  }

  @GetMapping("/distributions/{id}/project")
  public ProjectScope roundProject(@PathVariable UUID id) {
    return new ProjectScope(reports.roundProject(id));
  }

  @GetMapping("/distributions/{id}")
  public Round round(@PathVariable UUID id, @RequestHeader("X-Issuer-Project-Id") UUID project) {
    return reports.round(id, project);
  }

  @GetMapping("/projects/{id}/contracts")
  public Contract contract(
      @PathVariable UUID id, @RequestHeader("X-Issuer-Project-Id") UUID project) {
    return reports.contract(id, project);
  }

  @GetMapping("/projects/{projectId}/contracts/{contractId}/pdf")
  public ResponseEntity<byte[]> contractPdf(
      @PathVariable UUID projectId,
      @PathVariable UUID contractId,
      @RequestParam int version,
      @RequestHeader("X-Issuer-Project-Id") UUID scopedProject) {
    return ContractDocumentController.pdf(
        contractDocuments.forIssuer(projectId, scopedProject, contractId, version));
  }

  @GetMapping("/offerings/{id}/subscription-trends")
  public SubscriptionTrend subscriptionTrend(
      @PathVariable UUID id, @RequestHeader("X-Issuer-Project-Id") UUID project) {
    return reports.subscriptionTrend(id, project);
  }

  @GetMapping("/projects/{id}/performance-reports")
  public PerformanceReports performanceReports(
      @PathVariable UUID id,
      @RequestHeader("X-Issuer-Project-Id") UUID project,
      @ModelAttribute ReportPageCondition page) {
    return reports.performanceReports(id, project, page);
  }

  @GetMapping("/projects/{id}/reviews")
  public Reviews reviews(
      @PathVariable UUID id,
      @RequestHeader("X-Issuer-Project-Id") UUID project,
      @ModelAttribute ReportPageCondition page) {
    return reports.reviews(id, project, page);
  }

  @GetMapping("/projects/{id}/valuations")
  public Valuations valuations(
      @PathVariable UUID id,
      @RequestHeader("X-Issuer-Project-Id") UUID project,
      @ModelAttribute ReportPageCondition page) {
    return reports.valuations(id, project, page);
  }

  @GetMapping("/offerings/{id}/subscription-summary")
  public Offering offering(
      @PathVariable UUID id, @RequestHeader("X-Issuer-Project-Id") UUID project) {
    return reports.offering(id, project);
  }

  @GetMapping("/securities/{id}/distributions")
  public Distributions distributions(
      @PathVariable UUID id,
      @RequestHeader("X-Issuer-Project-Id") UUID project,
      @ModelAttribute ReportPageCondition page) {
    return reports.distributions(id, project, page);
  }

  @GetMapping("/offerings/{id}/allocation-results")
  public Allocation allocation(
      @PathVariable UUID id, @RequestHeader("X-Issuer-Project-Id") UUID project) {
    return reports.allocation(id, project);
  }

  @GetMapping("/securities/{id}/issuance-results")
  public Issuance issuance(
      @PathVariable UUID id, @RequestHeader("X-Issuer-Project-Id") UUID project) {
    return reports.issuance(id, project);
  }

  @GetMapping("/securities/{id}/funding-settlements")
  public Funding funding(
      @PathVariable UUID id, @RequestHeader("X-Issuer-Project-Id") UUID project) {
    return reports.funding(id, project);
  }

  @GetMapping({"/securities/{id}/overview", "/securities/{id}/rights-summary"})
  public Rights rights(
      @PathVariable UUID id,
      @RequestHeader("X-Issuer-Project-Id") UUID project,
      @RequestParam(required = false) Instant asOf) {
    return reports.rights(id, project, asOf);
  }

  @GetMapping("/securities/{id}/rights-events")
  public Events events(
      @PathVariable UUID id,
      @RequestHeader("X-Issuer-Project-Id") UUID project,
      @RequestParam(required = false) Instant from,
      @RequestParam(required = false) Instant to,
      @RequestParam(required = false) EventType eventType,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size) {
    return reports.events(id, project, from, to, eventType, page, size);
  }

  @GetMapping("/securities/{id}/trading-summary")
  public Trading trading(
      @PathVariable UUID id,
      @RequestHeader("X-Issuer-Project-Id") UUID project,
      @RequestParam(required = false) Instant from,
      @RequestParam(required = false) Instant to,
      @RequestParam(required = false) EventType eventType) {
    return reports.trading(id, project, from, to, eventType);
  }

  @GetMapping("/securities/{id}/closeout")
  public Closeout closeout(
      @PathVariable UUID id, @RequestHeader("X-Issuer-Project-Id") UUID project) {
    return reports.closeout(id, project);
  }

  public record ProjectScope(UUID projectId) {}
}
