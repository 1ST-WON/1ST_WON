package com.woncoin.mts.trading.controller;

import com.woncoin.mts.global.client.BrokerInvestorClient;
import com.woncoin.mts.trading.dto.TradingRead.Cash;
import com.woncoin.mts.trading.dto.TradingRead.Page;
import com.woncoin.mts.trading.dto.TradingRead.Position;
import com.woncoin.mts.trading.dto.TradingRead.Security;
import com.woncoin.mts.trading.dto.TradingRead.TradingStatus;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class TradingReadController {
  private final BrokerInvestorClient broker;

  @GetMapping("/accounts/{id}/cash-balances")
  public Cash cash(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return broker.cash(jwt.getSubject(), id);
  }

  @GetMapping("/positions")
  public Page<Position> positions(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(required = false) UUID accountId,
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return broker.positions(jwt.getSubject(), accountId, page, size);
  }

  @GetMapping("/positions/{securityId}")
  public Position position(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID securityId,
      @RequestParam(required = false) UUID accountId) {
    return broker.position(jwt.getSubject(), accountId, securityId);
  }

  @GetMapping("/tradable-securities")
  public Page<Security> securities(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(defaultValue = "OPEN") TradingStatus status,
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return broker.tradableSecurities(jwt.getSubject(), status, page, size);
  }

  @GetMapping("/tradable-securities/{id}")
  public Security security(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return broker.tradableSecurity(jwt.getSubject(), id);
  }
}
