package com.woncoin.broker.closeout.controller;

import com.woncoin.broker.closeout.dto.CloseoutDtos.*;
import com.woncoin.broker.closeout.service.CloseoutService;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class CloseoutController {
  private final CloseoutService service;

  @PostMapping("/securities/{id}/closeouts")
  public ResponseEntity<Status> start(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader("Idempotency-Key") String key,
      @Valid @RequestBody Start request) {
    var result = service.start(jwt.getSubject(), key, id, request);
    return ResponseEntity.accepted().location(location(result.closeoutId())).body(result);
  }

  @GetMapping("/closeouts/{id}")
  public Status status(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return service.status(jwt.getSubject(), id);
  }

  @GetMapping("/closeouts/{id}/manifest")
  public Manifest manifest(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return service.manifest(jwt.getSubject(), id);
  }

  @PostMapping("/closeouts/{id}/owner-approvals")
  public ResponseEntity<Approval> approve(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader("Idempotency-Key") String key,
      @Valid @RequestBody Approve request) {
    return ResponseEntity.accepted()
        .location(location(id))
        .body(service.approve(jwt.getSubject(), key, id, request));
  }

  private URI location(UUID id) {
    return URI.create("/api/v1/closeouts/" + id);
  }
}
