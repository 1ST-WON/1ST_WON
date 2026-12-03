package com.woncoin.broker.subscription.controller;

import com.woncoin.broker.subscription.dto.InvestorSubscriptions.*;
import com.woncoin.broker.subscription.service.InvestorSubscriptionService;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/internal/mts")
@RequiredArgsConstructor
public class InvestorSubscriptionController {
  private final InvestorSubscriptionService service;

  @PostMapping("/offerings/{id}/subscriptions")
  @ResponseStatus(HttpStatus.CREATED)
  public Applied apply(
      @RequestHeader("X-Mts-User-Id") long actor,
      @RequestHeader("Idempotency-Key") String key,
      @PathVariable UUID id,
      @Valid @RequestBody Apply request) {
    return service.apply(actor(actor), key, id, request);
  }

  @GetMapping("/subscriptions/{id}")
  public Subscription find(@RequestHeader("X-Mts-User-Id") long actor, @PathVariable UUID id) {
    return service.find(actor(actor), id);
  }

  @GetMapping("/subscriptions")
  public Page<Subscription> list(
      @RequestHeader("X-Mts-User-Id") long actor,
      @RequestParam(required = false) UUID offeringId,
      @RequestParam(required = false) Status status,
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return service.list(actor(actor), offeringId, status, page, size);
  }

  @GetMapping("/rights-extinguishments")
  public Page<Extinguishment> extinguishments(
      @RequestHeader("X-Mts-User-Id") long actor,
      @RequestParam(required = false) UUID securityId,
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return service.extinguishments(actor(actor), securityId, page, size);
  }

  private long actor(long actor) {
    if (actor < 1) throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    return actor;
  }
}
