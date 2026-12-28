package com.woncoin.broker.projectreview.controller;

import com.woncoin.broker.projectreview.dto.ProjectReviews.DecisionRequest;
import com.woncoin.broker.projectreview.dto.ProjectReviews.Page;
import com.woncoin.broker.projectreview.dto.ProjectReviews.ReviewDetail;
import com.woncoin.broker.projectreview.dto.ProjectReviews.ReviewUpdate;
import com.woncoin.broker.projectreview.dto.ProjectReviews.RiskDiagnosis;
import com.woncoin.broker.projectreview.dto.ProjectReviews.Status;
import com.woncoin.broker.projectreview.dto.ProjectReviews.SupplementRequest;
import com.woncoin.broker.projectreview.service.ProjectReviewService;
import com.woncoin.broker.projectreview.service.ProjectRiskService;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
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
@RequestMapping("/api/v1/project-reviews")
@RequiredArgsConstructor
public class ProjectReviewController {
  private final ProjectReviewService reviews;
  private final ProjectRiskService risk;

  @GetMapping
  public Page list(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(required = false) Status status,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size,
      @RequestParam(defaultValue = "false") boolean includeProject) {
    return reviews.list(jwt.getSubject(), status, page, size, includeProject);
  }

  @GetMapping("/{id}")
  public ReviewDetail detail(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestParam(defaultValue = "false") boolean includeProject) {
    return reviews.detail(jwt.getSubject(), id, includeProject);
  }

  @PostMapping("/{id}/risk-diagnosis")
  public RiskDiagnosis diagnoseRisk(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return risk.diagnose(jwt.getSubject(), id);
  }

  @GetMapping(
      value = "/{id}/documents/{documentId}/file",
      produces = MediaType.APPLICATION_PDF_VALUE)
  public ResponseEntity<byte[]> document(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @PathVariable UUID documentId) {
    return ResponseEntity.ok()
        .contentType(MediaType.APPLICATION_PDF)
        .cacheControl(CacheControl.noStore())
        .body(reviews.documentPdf(jwt.getSubject(), id, documentId));
  }

  @PostMapping("/{id}/supplement-requests")
  @ResponseStatus(HttpStatus.ACCEPTED)
  public ReviewUpdate requestSupplement(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody SupplementRequest input) {
    return reviews.requestSupplement(jwt.getSubject(), id, key, input);
  }

  @PostMapping("/{id}/decisions")
  @ResponseStatus(HttpStatus.ACCEPTED)
  public ReviewUpdate decide(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody DecisionRequest input) {
    return reviews.decide(jwt.getSubject(), id, key, input);
  }
}
