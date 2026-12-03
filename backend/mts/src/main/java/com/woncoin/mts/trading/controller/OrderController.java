package com.woncoin.mts.trading.controller;

import com.woncoin.mts.global.client.BrokerInvestorClient;
import com.woncoin.mts.trading.dto.Orders.Cancel;
import com.woncoin.mts.trading.dto.Orders.Cancellation;
import com.woncoin.mts.trading.dto.Orders.Create;
import com.woncoin.mts.trading.dto.Orders.Order;
import com.woncoin.mts.trading.dto.Orders.Status;
import com.woncoin.mts.trading.dto.TradingRead.Page;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.net.URI;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/orders")
@RequiredArgsConstructor
public class OrderController {
  private final BrokerInvestorClient broker;

  @PostMapping
  public ResponseEntity<Order> create(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader("Idempotency-Key") @NotBlank @Size(max = 255) String key,
      @Valid @RequestBody Create request) {
    var result = broker.createOrder(jwt.getSubject(), key, request);
    return ResponseEntity.accepted()
        .location(URI.create("/api/v1/orders/" + result.orderId()))
        .body(result);
  }

  @GetMapping
  public Page<Order> list(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(required = false) Status status,
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return broker.orders(jwt.getSubject(), status, page, size);
  }

  @GetMapping("/{id}")
  public Order get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return broker.order(jwt.getSubject(), id);
  }

  @PostMapping("/{id}/cancellations")
  public ResponseEntity<Cancellation> cancel(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader("Idempotency-Key") @NotBlank @Size(max = 255) String key,
      @Valid @RequestBody Cancel request) {
    var result = broker.cancelOrder(jwt.getSubject(), key, id, request);
    return ResponseEntity.accepted().location(URI.create("/api/v1/orders/" + id)).body(result);
  }
}
