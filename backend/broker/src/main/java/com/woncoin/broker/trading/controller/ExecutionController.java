package com.woncoin.broker.trading.controller;

import com.woncoin.broker.trading.dto.ExecutionApi.ExecutionStatus;
import com.woncoin.broker.trading.dto.ExecutionApi.HistoryFilter;
import com.woncoin.broker.trading.dto.ExecutionApi.InvestorExecution;
import com.woncoin.broker.trading.dto.ExecutionApi.Page;
import com.woncoin.broker.trading.dto.ExecutionApi.PageFilter;
import com.woncoin.broker.trading.dto.ExecutionApi.Position;
import com.woncoin.broker.trading.dto.ExecutionApi.Request;
import com.woncoin.broker.trading.dto.ExecutionApi.RightsEvent;
import com.woncoin.broker.trading.dto.ExecutionApi.StaffExecution;
import com.woncoin.broker.trading.dto.ExecutionApi.StaffFilter;
import com.woncoin.broker.trading.dto.ExecutionApi.Status;
import com.woncoin.broker.trading.service.ExecutionService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.UriComponentsBuilder;

@RestController
@RequiredArgsConstructor
public class ExecutionController {
  private final ExecutionService service;

  @PostMapping("/api/v1/executions")
  public ResponseEntity<Status> accept(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody Request input) {
    Status status = service.accept(jwt.getSubject(), key, input);
    return ResponseEntity.accepted()
        .location(
            UriComponentsBuilder.fromPath("/api/v1/executions")
                .pathSegment("{tradeId}")
                .encode()
                .buildAndExpand(status.tradeId())
                .toUri())
        .body(status);
  }

  @GetMapping("/api/v1/executions")
  public Page<StaffExecution> staffExecutions(
      @AuthenticationPrincipal Jwt jwt, @Valid @ModelAttribute StaffFilter filter) {
    return service.staffExecutions(jwt.getSubject(), filter);
  }

  @GetMapping("/api/v1/executions/{tradeId}")
  public Status get(@AuthenticationPrincipal Jwt jwt, @PathVariable String tradeId) {
    return service.get(jwt.getSubject(), tradeId);
  }

  @GetMapping("/api/v1/internal/mts/executions")
  public Page<InvestorExecution> investorExecutions(
      @RequestHeader("X-Mts-User-Id") @Min(1) long actor,
      @RequestParam(required = false) UUID orderId,
      @RequestParam(required = false) UUID securityId,
      @RequestParam(required = false) ExecutionStatus status,
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return service.investorExecutions(actor, orderId, securityId, status, page, size);
  }

  @GetMapping("/api/v1/internal/mts/executions/{tradeId}")
  public InvestorExecution investorExecution(
      @RequestHeader("X-Mts-User-Id") @Min(1) long actor, @PathVariable String tradeId) {
    return service.investorExecution(actor, tradeId);
  }

  @GetMapping("/api/v1/securities/{id}/positions")
  public Page<Position> positions(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @Valid @ModelAttribute PageFilter filter) {
    return service.positions(jwt.getSubject(), id, filter);
  }

  @GetMapping("/api/v1/securities/{id}/rights-events")
  public Page<RightsEvent> history(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @Valid @ModelAttribute HistoryFilter filter) {
    return service.history(jwt.getSubject(), id, filter);
  }
}
