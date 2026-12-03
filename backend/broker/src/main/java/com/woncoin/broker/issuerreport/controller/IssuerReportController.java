package com.woncoin.broker.issuerreport.controller;

import com.woncoin.broker.issuerreport.dto.IssuerReports.*;
import com.woncoin.broker.issuerreport.service.IssuerReportService;
import java.time.Instant;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/internal/issuer")
@RequiredArgsConstructor
public class IssuerReportController {
  private final IssuerReportService reports;

  @GetMapping("/offerings/{id}/project")
  public ProjectScope offeringProject(@PathVariable UUID id) {
    return new ProjectScope(reports.offeringProject(id));
  }

  @GetMapping("/securities/{id}/project")
  public ProjectScope securityProject(@PathVariable UUID id) {
    return new ProjectScope(reports.securityProject(id));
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
