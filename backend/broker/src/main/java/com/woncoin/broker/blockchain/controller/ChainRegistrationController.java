package com.woncoin.broker.blockchain.controller;

import com.woncoin.broker.blockchain.dto.ChainRegistration.Accepted;
import com.woncoin.broker.blockchain.dto.ChainRegistration.Details;
import com.woncoin.broker.blockchain.dto.ChainRegistration.Request;
import com.woncoin.broker.blockchain.service.ChainRegistrationService;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/securities/{id}")
@RequiredArgsConstructor
public class ChainRegistrationController {

  private final ChainRegistrationService service;

  @PostMapping("/chain-registrations")
  public ResponseEntity<Accepted> submit(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody Request request) {
    var accepted = service.submit(jwt.getSubject(), key, id, request);
    return ResponseEntity.accepted()
        .location(URI.create("/api/v1/securities/" + id + "/chain-registration"))
        .body(accepted);
  }

  @GetMapping("/chain-registration")
  public Details get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return service.get(jwt.getSubject(), id);
  }
}
