package com.woncoin.broker.issuance.controller;

import com.woncoin.broker.issuance.dto.IssuanceDtos.*;
import com.woncoin.broker.issuance.service.IssuanceService;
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
public class IssuanceController {
  private final IssuanceService service;

  @PostMapping("/securities/{id}/issuances")
  public ResponseEntity<Status> create(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader("Idempotency-Key") String key,
      @Valid @RequestBody Create request) {
    var response = service.create(jwt.getSubject(), key, id, request);
    return ResponseEntity.accepted().location(location(response.issuanceId())).body(response);
  }

  @GetMapping("/issuances/{id}")
  public Status status(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return service.status(jwt.getSubject(), id);
  }

  @GetMapping("/issuances/{id}/manifest")
  public Manifest manifest(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return service.manifest(jwt.getSubject(), id);
  }

  @PostMapping("/issuances/{id}/owner-approvals")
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
    return URI.create("/api/v1/issuances/" + id);
  }
}
