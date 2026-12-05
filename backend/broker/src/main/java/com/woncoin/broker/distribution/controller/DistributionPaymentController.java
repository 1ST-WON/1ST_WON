package com.woncoin.broker.distribution.controller;

import com.woncoin.broker.distribution.dto.DistributionPayments.*;
import com.woncoin.broker.distribution.service.DistributionPaymentService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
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
@RequestMapping("/api/v1/distributions")
@RequiredArgsConstructor
public class DistributionPaymentController {
  private final DistributionPaymentService service;

  @GetMapping
  public Page list(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(required = false) RoundStatus status,
      @RequestParam(required = false) String productName,
      @RequestParam(required = false) String companyName,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
          LocalDate confirmedDate,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size) {
    return service.list(
        jwt.getSubject(), new Filter(status, productName, confirmedDate), companyName, page, size);
  }

  @GetMapping("/{id}")
  public Detail detail(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return service.detail(jwt.getSubject(), id);
  }

  @PostMapping("/{id}/confirmations")
  public Confirmed confirm(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody Confirm request) {
    return service.confirm(jwt.getSubject(), key, id, request);
  }

  @PostMapping("/{id}/payments")
  @ResponseStatus(HttpStatus.ACCEPTED)
  public Result execute(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody Execute request) {
    return service.execute(jwt.getSubject(), key, id, request);
  }

  @GetMapping("/{id}/payments")
  public Result payments(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestParam(required = false) LineStatus status) {
    return service.payments(jwt.getSubject(), id, status);
  }
}
