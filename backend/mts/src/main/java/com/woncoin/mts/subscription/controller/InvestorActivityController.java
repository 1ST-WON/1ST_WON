package com.woncoin.mts.subscription.controller;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.mts.AccountPin;
import com.woncoin.common.mts.InvestorReadiness.*;
import com.woncoin.mts.global.client.BrokerInvestorClient;
import com.woncoin.mts.subscription.dto.InvestorActivity.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.net.URI;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class InvestorActivityController {
  private final BrokerInvestorClient broker;

  @GetMapping("/accounts")
  public Account account(@AuthenticationPrincipal Jwt jwt) {
    return broker.account(jwt.getSubject());
  }

  @PostMapping("/accounts")
  public ResponseEntity<Account> open(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody AccountPin request) {
    return ResponseEntity.accepted()
        .location(URI.create("/api/v1/accounts"))
        .body(broker.open(jwt.getSubject(), requireKey(key), request));
  }

  @PostMapping("/accounts/{id}/pin-registrations")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void registerPin(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody AccountPin request) {
    broker.registerPin(jwt.getSubject(), id, requireKey(key), request);
  }

  @PostMapping("/accounts/{id}/pin-verifications")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void verifyPin(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @Valid @RequestBody AccountPin request) {
    broker.verifyPin(jwt.getSubject(), id, request);
  }

  @PostMapping("/offerings/{id}/disclosure-acknowledgments")
  @ResponseStatus(HttpStatus.CREATED)
  public DisclosureAcknowledged acknowledge(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody DisclosureRequest request) {
    return broker.acknowledge(jwt.getSubject(), requireKey(key), id, request);
  }

  @PostMapping("/order-validations")
  public OrderValidation validateOrder(
      @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody OrderValidationRequest request) {
    return broker.validateOrder(jwt.getSubject(), request);
  }

  @PostMapping("/offerings/{id}/subscriptions")
  public ResponseEntity<Applied> apply(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody Apply request) {
    var response = broker.apply(jwt.getSubject(), requireKey(key), id, request);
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

  private static String requireKey(String key) {
    if (key == null || key.isBlank() || key.length() > 255)
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    return key;
  }
}
