package com.woncoin.issuer.report.controller;

import com.woncoin.issuer.report.dto.IssuerReports.*;
import com.woncoin.issuer.report.service.IssuerReportService;
import java.time.Instant;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class IssuerReportController {
  private final IssuerReportService reports;

  @GetMapping("/offerings/{id}/allocation-results")
  public Allocation allocation(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return reports.allocation(Long.parseLong(jwt.getSubject()), id);
  }

  @GetMapping("/securities/{id}/issuance-results")
  public Issuance issuance(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return reports.issuance(Long.parseLong(jwt.getSubject()), id);
  }

  @GetMapping("/securities/{id}/funding-settlements")
  public Funding funding(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return reports.funding(Long.parseLong(jwt.getSubject()), id);
  }

  @GetMapping("/securities/{id}/overview")
  public Rights overview(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestParam(required = false) Instant asOf) {
    return reports.overview(Long.parseLong(jwt.getSubject()), id, asOf);
  }

  @GetMapping("/securities/{id}/rights-summary")
  public Rights rights(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestParam(required = false) Instant asOf) {
    return reports.rights(Long.parseLong(jwt.getSubject()), id, asOf);
  }

  @GetMapping("/securities/{id}/rights-events")
  public Events events(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestParam(required = false) Instant from,
      @RequestParam(required = false) Instant to,
      @RequestParam(required = false) EventType eventType,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size) {
    return reports.events(Long.parseLong(jwt.getSubject()), id, from, to, eventType, page, size);
  }

  @GetMapping("/securities/{id}/trading-summary")
  public Trading trading(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestParam(required = false) Instant from,
      @RequestParam(required = false) Instant to,
      @RequestParam(required = false) EventType eventType) {
    return reports.trading(Long.parseLong(jwt.getSubject()), id, from, to, eventType);
  }

  @GetMapping("/securities/{id}/closeout")
  public Closeout closeout(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return reports.closeout(Long.parseLong(jwt.getSubject()), id);
  }
}
