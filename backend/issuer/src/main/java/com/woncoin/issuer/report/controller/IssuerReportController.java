package com.woncoin.issuer.report.controller;

import com.woncoin.issuer.report.dto.IssuerReports.*;
import com.woncoin.issuer.report.dto.ReportPageCondition;
import com.woncoin.issuer.report.service.IssuerReportService;
import jakarta.validation.Valid;
import java.time.Instant;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.WebDataBinder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.support.ExtendedServletRequestDataBinder;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class IssuerReportController {
  private final IssuerReportService reports;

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

  @GetMapping("/projects/{id}/reviews")
  public Reviews reviews(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @Valid @ModelAttribute ReportPageCondition page) {
    return reports.reviews(Long.parseLong(jwt.getSubject()), id, page);
  }

  @GetMapping("/projects/{id}/valuations")
  public Valuations valuations(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @Valid @ModelAttribute ReportPageCondition page) {
    return reports.valuations(Long.parseLong(jwt.getSubject()), id, page);
  }

  @GetMapping("/offerings/{id}")
  public Offering offering(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return reports.offering(Long.parseLong(jwt.getSubject()), id);
  }

  @GetMapping("/securities/{id}/distributions")
  public Distributions distributions(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @Valid @ModelAttribute ReportPageCondition page) {
    return reports.distributions(Long.parseLong(jwt.getSubject()), id, page);
  }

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
