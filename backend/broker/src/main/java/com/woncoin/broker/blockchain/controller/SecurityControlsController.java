package com.woncoin.broker.blockchain.controller;

import com.woncoin.broker.blockchain.dto.SecurityControls.Accepted;
import com.woncoin.broker.blockchain.dto.SecurityControls.Details;
import com.woncoin.broker.blockchain.dto.SecurityControls.IdentityRegistrationFilter;
import com.woncoin.broker.blockchain.dto.SecurityControls.IdentityRegistrationPage;
import com.woncoin.broker.blockchain.dto.SecurityControls.IdentityRequest;
import com.woncoin.broker.blockchain.dto.SecurityControls.RestrictionRequest;
import com.woncoin.broker.blockchain.dto.SecurityControls.TradingRequest;
import com.woncoin.broker.blockchain.service.SecurityControlsService;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.WebDataBinder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.InitBinder;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ExtendedServletRequestDataBinder;

@RestController
@RequestMapping("/api/v1/securities/{id}")
@RequiredArgsConstructor
public class SecurityControlsController {

  private static final String OPERATIONS = "/control-operations";
  private final SecurityControlsService service;

  @InitBinder("identityRegistrationFilter")
  void queryParametersOnly(WebDataBinder binder) {
    ((ExtendedServletRequestDataBinder) binder).setHeaderPredicate(name -> false);
    binder.setFieldDefaultPrefix(null);
    binder.setFieldMarkerPrefix(null);
  }

  @GetMapping("/identity-registrations")
  public IdentityRegistrationPage listIdentityRegistrations(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @Valid @ModelAttribute IdentityRegistrationFilter filter) {
    return service.listIdentityRegistrations(jwt.getSubject(), id, filter);
  }

  @PostMapping("/identity-registrations")
  public ResponseEntity<Accepted> registerIdentity(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody IdentityRequest request) {
    return accepted(id, service.registerIdentity(jwt.getSubject(), key, id, request));
  }

  @PostMapping("/transfer-restrictions")
  public ResponseEntity<Accepted> restrict(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody RestrictionRequest request) {
    return accepted(id, service.restrict(jwt.getSubject(), key, id, request));
  }

  @PostMapping("/trading-suspensions")
  public ResponseEntity<Accepted> suspend(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody TradingRequest request) {
    return accepted(id, service.suspend(jwt.getSubject(), key, id, request));
  }

  @PostMapping("/trading-resumptions")
  public ResponseEntity<Accepted> resume(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody TradingRequest request) {
    return accepted(id, service.resume(jwt.getSubject(), key, id, request));
  }

  @GetMapping(OPERATIONS + "/{operationId}")
  public Details get(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @PathVariable UUID operationId) {
    return service.get(jwt.getSubject(), id, operationId);
  }

  private ResponseEntity<Accepted> accepted(UUID id, Accepted operation) {
    return ResponseEntity.accepted()
        .location(
            URI.create("/api/v1/securities/" + id + OPERATIONS + "/" + operation.operationId()))
        .body(operation);
  }
}
