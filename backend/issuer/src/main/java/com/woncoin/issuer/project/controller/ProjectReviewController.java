package com.woncoin.issuer.project.controller;

import com.woncoin.issuer.project.dto.ReviewRequest;
import com.woncoin.issuer.project.dto.ReviewRequestResponse;
import com.woncoin.issuer.project.dto.ReviewSupplementRequest;
import com.woncoin.issuer.project.service.ProjectReviewService;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/projects/{id}")
@RequiredArgsConstructor
public class ProjectReviewController {

  private final ProjectReviewService projectReviewService;

  @PostMapping("/review-requests")
  @ResponseStatus(HttpStatus.ACCEPTED)
  public ReviewRequestResponse requestReview(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @PathVariable UUID id,
      @Valid @RequestBody ReviewRequest request) {
    return projectReviewService.requestReview(Long.parseLong(jwt.getSubject()), key, id, request);
  }

  @PostMapping("/review-supplements")
  @ResponseStatus(HttpStatus.ACCEPTED)
  public ReviewRequestResponse submitSupplement(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @PathVariable UUID id,
      @Valid @RequestBody ReviewSupplementRequest request) {
    return projectReviewService.submitSupplement(
        Long.parseLong(jwt.getSubject()), key, id, request);
  }
}
