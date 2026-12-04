package com.woncoin.mts.trading.controller;

import com.woncoin.mts.global.client.BrokerInvestorClient;
import com.woncoin.mts.trading.dto.Executions.Detail;
import com.woncoin.mts.trading.dto.Executions.Status;
import com.woncoin.mts.trading.dto.TradingRead.Page;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/executions")
@RequiredArgsConstructor
public class ExecutionController {
  private final BrokerInvestorClient broker;

  @GetMapping
  public Page<Detail> list(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(required = false) UUID orderId,
      @RequestParam(required = false) UUID securityId,
      @RequestParam(required = false) Status status,
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return broker.executions(jwt.getSubject(), orderId, securityId, status, page, size);
  }

  @GetMapping("/{tradeId}")
  public Detail get(@AuthenticationPrincipal Jwt jwt, @PathVariable String tradeId) {
    return broker.execution(jwt.getSubject(), tradeId);
  }
}
