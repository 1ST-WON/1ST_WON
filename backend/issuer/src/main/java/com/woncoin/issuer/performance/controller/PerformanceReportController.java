package com.woncoin.issuer.performance.controller;

import com.woncoin.issuer.performance.dto.PerformanceReportRequest;
import com.woncoin.issuer.performance.dto.PerformanceReportResponse;
import com.woncoin.issuer.performance.dto.PerformanceReports;
import com.woncoin.issuer.performance.service.PerformanceReportService;
import com.woncoin.issuer.report.controller.StrictUuidEditor;
import com.woncoin.issuer.report.dto.ReportPageCondition;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.WebDataBinder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.InitBinder;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ExtendedServletRequestDataBinder;

@RestController
@RequestMapping("/api/v1/projects/{id}/performance-reports")
@RequiredArgsConstructor
public class PerformanceReportController {

  private final PerformanceReportService performanceReportService;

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

  @PostMapping
  @ResponseStatus(HttpStatus.ACCEPTED)
  public PerformanceReportResponse submit(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @PathVariable UUID id,
      @Valid @RequestBody PerformanceReportRequest request) {
    return performanceReportService.submit(Long.parseLong(jwt.getSubject()), key, id, request);
  }

  @GetMapping
  public PerformanceReports list(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @Valid @ModelAttribute ReportPageCondition page) {
    return performanceReportService.list(Long.parseLong(jwt.getSubject()), id, page);
  }
}
