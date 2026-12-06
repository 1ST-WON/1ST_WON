package com.woncoin.broker.company.controller;

import com.woncoin.broker.company.dto.CompanyReviews.Accepted;
import com.woncoin.broker.company.dto.CompanyReviews.DecisionRequest;
import com.woncoin.broker.company.dto.CompanyReviews.Page;
import com.woncoin.broker.company.dto.CompanyReviews.RegistrationDetail;
import com.woncoin.broker.company.dto.CompanyReviews.Status;
import com.woncoin.broker.company.service.CompanyReviewService;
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
@RequestMapping("/api/v1/companies")
@RequiredArgsConstructor
public class CompanyReviewController {
  private final CompanyReviewService service;

  @GetMapping("/{id}")
  public RegistrationDetail detail(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return service.detail(jwt.getSubject(), id);
  }

  @GetMapping
  public Page list(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(required = false) Status status,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size) {
    return service.list(jwt.getSubject(), status, page, size);
  }

  @PostMapping("/{id}/registration-decisions")
  @ResponseStatus(HttpStatus.ACCEPTED)
  public Accepted decide(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody DecisionRequest input) {
    return service.decide(jwt.getSubject(), key, id, input);
  }
}
