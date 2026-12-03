package com.woncoin.broker.trading.controller;

import com.woncoin.broker.trading.dto.TradingActivation.Request;
import com.woncoin.broker.trading.dto.TradingActivation.Response;
import com.woncoin.broker.trading.service.TradingActivationService;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class TradingActivationController {

  private final TradingActivationService service;

  @PostMapping("/api/v1/securities/{id}/trading-activations")
  public Response activate(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody Request request) {
    return service.activate(jwt.getSubject(), key, id, request);
  }
}
