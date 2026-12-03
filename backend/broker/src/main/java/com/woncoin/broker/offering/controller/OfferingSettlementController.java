package com.woncoin.broker.offering.controller;

import com.woncoin.broker.offering.dto.SettlementDtos.*;
import com.woncoin.broker.offering.service.OfferingSettlementService;
import jakarta.validation.Valid;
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
public class OfferingSettlementController {
  private final OfferingSettlementService service;

  @PostMapping("/offerings/{id}/allocation-runs")
  @ResponseStatus(HttpStatus.CREATED)
  public Allocation allocate(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader("Idempotency-Key") String key,
      @PathVariable UUID id,
      @Valid @RequestBody Allocate request) {
    return service.allocate(jwt.getSubject(), key, id, request);
  }

  @GetMapping("/offerings/{id}/allocation-runs")
  public Allocation allocation(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return service.allocation(jwt.getSubject(), id);
  }

  @PostMapping("/offerings/{id}/payment-reconciliations")
  @ResponseStatus(HttpStatus.CREATED)
  public Payment settle(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader("Idempotency-Key") String key,
      @PathVariable UUID id,
      @Valid @RequestBody Settle request) {
    return service.settle(jwt.getSubject(), key, id, request);
  }

  @GetMapping("/offerings/{id}/payment-reconciliations")
  public Payment payment(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return service.payment(jwt.getSubject(), id);
  }

  @PostMapping("/offerings/{id}/electronic-registrations")
  @ResponseStatus(HttpStatus.CREATED)
  public Registration register(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader("Idempotency-Key") String key,
      @PathVariable UUID id,
      @Valid @RequestBody Register request) {
    return service.register(jwt.getSubject(), key, id, request);
  }

  @PostMapping("/electronic-registrations/{id}/decisions")
  public Registration decide(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader("Idempotency-Key") String key,
      @PathVariable UUID id,
      @Valid @RequestBody Decide request) {
    return service.decide(jwt.getSubject(), key, id, request);
  }

  @GetMapping("/electronic-registrations/{id}")
  public Registration registration(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return service.registration(jwt.getSubject(), id);
  }

  @PostMapping("/securities/{id}/funding-payouts")
  public ResponseEntity<Payout> funding(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader("Idempotency-Key") String key,
      @PathVariable UUID id,
      @Valid @RequestBody Funding request) {
    var result = service.funding(jwt.getSubject(), key, id, request);
    return ResponseEntity.accepted()
        .location(
            URI.create("/api/v1/securities/" + id + "/funding-payouts/" + result.fundingPayoutId()))
        .body(result);
  }

  @GetMapping("/securities/{id}/funding-payouts/{payoutId}")
  public Payout fundingResult(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @PathVariable UUID payoutId) {
    return service.fundingResult(jwt.getSubject(), id, payoutId);
  }

  @PostMapping("/securities/{id}/distribution-rounds")
  @ResponseStatus(HttpStatus.CREATED)
  public Distribution distribute(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader("Idempotency-Key") String key,
      @PathVariable UUID id,
      @Valid @RequestBody Distribute request) {
    return service.distribution(jwt.getSubject(), key, id, request);
  }
}
