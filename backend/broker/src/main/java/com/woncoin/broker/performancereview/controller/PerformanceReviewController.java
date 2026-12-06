package com.woncoin.broker.performancereview.controller;

import com.woncoin.broker.performancereview.dto.PerformanceReviews.Decided;
import com.woncoin.broker.performancereview.dto.PerformanceReviews.DecisionRequest;
import com.woncoin.broker.performancereview.dto.PerformanceReviews.Detail;
import com.woncoin.broker.performancereview.dto.PerformanceReviews.Page;
import com.woncoin.broker.performancereview.dto.PerformanceReviews.Status;
import com.woncoin.broker.performancereview.service.PerformanceReviewService;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/performance-reports")
@RequiredArgsConstructor
public class PerformanceReviewController {
  private final PerformanceReviewService reports;

  @GetMapping
  public Page list(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(required = false) Status status,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size) {
    return reports.list(jwt.getSubject(), status, page, size);
  }

  @GetMapping("/{id}")
  public Detail detail(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return reports.detail(jwt.getSubject(), id);
  }

  @PostMapping("/{id}/decisions")
  @ResponseStatus(HttpStatus.ACCEPTED)
  public Decided decide(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody DecisionRequest request) {
    return reports.decide(jwt.getSubject(), id, key, request);
  }
}
