package com.woncoin.broker.offering.controller;

import com.woncoin.broker.offering.dto.OfferingRequests.Create;
import com.woncoin.broker.offering.dto.OfferingRequests.Publish;
import com.woncoin.broker.offering.dto.OfferingRequests.SubscriptionFilter;
import com.woncoin.broker.offering.dto.OfferingResponses.Created;
import com.woncoin.broker.offering.dto.OfferingResponses.Published;
import com.woncoin.broker.offering.dto.OfferingResponses.Subscriptions;
import com.woncoin.broker.offering.service.OfferingService;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/offerings")
@RequiredArgsConstructor
public class OfferingController {

  private final OfferingService service;

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public Created create(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody Create request) {
    return service.create(jwt.getSubject(), key, request);
  }

  @PostMapping("/{id}/publications")
  public Published publish(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody Publish request) {
    return service.publish(jwt.getSubject(), key, id, request);
  }

  @GetMapping("/{id}/subscriptions")
  public Subscriptions subscriptions(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @Valid @ModelAttribute SubscriptionFilter filter) {
    return service.subscriptions(jwt.getSubject(), id, filter);
  }
}
