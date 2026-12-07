package com.woncoin.broker.trading.controller;

import com.woncoin.broker.trading.dto.ExecutionApi.Page;
import com.woncoin.broker.trading.dto.ReconciliationApi.Case;
import com.woncoin.broker.trading.dto.ReconciliationApi.Filter;
import com.woncoin.broker.trading.dto.ReconciliationApi.Retry;
import com.woncoin.broker.trading.service.TradeReconciliationService;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/reconciliation-cases")
@RequiredArgsConstructor
public class ReconciliationController {
  private final TradeReconciliationService service;

  @GetMapping
  public Page<Case> list(@AuthenticationPrincipal Jwt jwt, @Valid @ModelAttribute Filter filter) {
    return service.list(jwt.getSubject(), filter);
  }

  @GetMapping("/{id}")
  public Case get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return service.get(jwt.getSubject(), id);
  }

  @PostMapping("/{id}/retries")
  public ResponseEntity<Case> retry(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody Retry request) {
    return ResponseEntity.accepted()
        .location(URI.create("/api/v1/reconciliation-cases"))
        .body(service.request(jwt.getSubject(), key, id, request));
  }
}
