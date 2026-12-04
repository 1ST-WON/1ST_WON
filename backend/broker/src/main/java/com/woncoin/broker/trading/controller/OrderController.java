package com.woncoin.broker.trading.controller;

import com.woncoin.broker.trading.dto.ExecutionApi.Page;
import com.woncoin.broker.trading.dto.OrderApi.Cancel;
import com.woncoin.broker.trading.dto.OrderApi.Cancellation;
import com.woncoin.broker.trading.dto.OrderApi.Create;
import com.woncoin.broker.trading.dto.OrderApi.InvestorOrder;
import com.woncoin.broker.trading.dto.OrderApi.OrderStatus;
import com.woncoin.broker.trading.dto.OrderApi.StaffOrder;
import com.woncoin.broker.trading.service.OrderService;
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
@RequiredArgsConstructor
public class OrderController {
  private static final String INVESTOR = "/api/v1/internal/mts/orders";
  private static final String STAFF = "/api/v1/orders";
  private final OrderService service;

  @PostMapping(INVESTOR)
  public ResponseEntity<InvestorOrder> create(
      @RequestHeader("X-Mts-User-Id") @Min(1) long actor,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody Create request) {
    var order = service.create(actor, key, request);
    return ResponseEntity.accepted()
        .location(URI.create(INVESTOR + "/" + order.orderId()))
        .body(order);
  }

  @GetMapping(INVESTOR)
  public Page<InvestorOrder> investorOrders(
      @RequestHeader("X-Mts-User-Id") @Min(1) long actor,
      @RequestParam(required = false) OrderStatus status,
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return service.investorOrders(actor, status, page, size);
  }

  @GetMapping(INVESTOR + "/{id}")
  public InvestorOrder investorOrder(
      @RequestHeader("X-Mts-User-Id") @Min(1) long actor, @PathVariable UUID id) {
    return service.investorOrder(actor, id);
  }

  @PostMapping(INVESTOR + "/{id}/cancellations")
  public ResponseEntity<Cancellation> cancel(
      @RequestHeader("X-Mts-User-Id") @Min(1) long actor,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody Cancel request) {
    return ResponseEntity.accepted()
        .location(URI.create(INVESTOR + "/" + id))
        .body(service.cancel(actor, key, id, request));
  }

  @GetMapping(STAFF)
  public Page<StaffOrder> staffOrders(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(required = false) UUID securityId,
      @RequestParam(required = false) OrderStatus status,
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return service.staffOrders(jwt.getSubject(), securityId, status, page, size);
  }

  @GetMapping(STAFF + "/{id}")
  public StaffOrder staffOrder(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return service.staffOrder(jwt.getSubject(), id);
  }
}
