package com.woncoin.broker.trading.controller;

import com.woncoin.broker.trading.dto.InvestorTradingRead.Cash;
import com.woncoin.broker.trading.dto.InvestorTradingRead.Page;
import com.woncoin.broker.trading.dto.InvestorTradingRead.Position;
import com.woncoin.broker.trading.dto.InvestorTradingRead.Security;
import com.woncoin.broker.trading.dto.InvestorTradingRead.TradingStatus;
import com.woncoin.broker.trading.service.InvestorTradingReadService;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/internal/mts")
@RequiredArgsConstructor
public class InvestorTradingReadController {
  private final InvestorTradingReadService service;

  @GetMapping("/accounts/{id}/cash-balances")
  public Cash cash(@RequestHeader("X-Mts-User-Id") @Min(1) long actor, @PathVariable UUID id) {
    return service.cash(actor, id);
  }

  @GetMapping("/positions")
  public Page<Position> positions(
      @RequestHeader("X-Mts-User-Id") @Min(1) long actor,
      @RequestParam(required = false) UUID accountId,
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return service.positions(actor, accountId, page, size);
  }

  @GetMapping("/positions/{securityId}")
  public Position position(
      @RequestHeader("X-Mts-User-Id") @Min(1) long actor,
      @PathVariable UUID securityId,
      @RequestParam(required = false) UUID accountId) {
    return service.position(actor, accountId, securityId);
  }

  @GetMapping("/tradable-securities")
  public Page<Security> securities(
      @RequestHeader("X-Mts-User-Id") @Min(1) long actor,
      @RequestParam(defaultValue = "OPEN") TradingStatus status,
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return service.securities(status, page, size);
  }

  @GetMapping("/tradable-securities/{id}")
  public Security security(
      @RequestHeader("X-Mts-User-Id") @Min(1) long actor, @PathVariable UUID id) {
    return service.security(id);
  }
}
