package com.woncoin.mts.subscription.controller;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.mts.global.client.BrokerInvestorClient;
import com.woncoin.mts.subscription.dto.InvestorActivity.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.net.URI;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class InvestorActivityController {
  private final BrokerInvestorClient broker;

  @PostMapping("/offerings/{id}/subscriptions")
  public ResponseEntity<Applied> apply(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody Apply request) {
    if (key == null || key.isBlank() || key.length() > 255)
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    var response = broker.apply(jwt.getSubject(), key, id, request);
    return ResponseEntity.created(URI.create("/api/v1/subscriptions/" + response.subscriptionId()))
        .body(response);
  }

  @GetMapping("/subscriptions/{id}")
  public Subscription find(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return broker.find(jwt.getSubject(), id);
  }

  @GetMapping("/subscriptions")
  public Page<Subscription> list(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(required = false) UUID offeringId,
      @RequestParam(required = false) Status status,
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return broker.list(jwt.getSubject(), offeringId, status, page, size);
  }

  @GetMapping("/rights-extinguishments")
  public Page<Extinguishment> extinguishments(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(required = false) UUID securityId,
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return broker.extinguishments(jwt.getSubject(), securityId, page, size);
  }
}
