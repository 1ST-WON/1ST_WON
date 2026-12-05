package com.woncoin.issuer.distribution.controller;

import com.woncoin.issuer.distribution.dto.PayoutRequest;
import com.woncoin.issuer.distribution.dto.PayoutRequestResponse;
import com.woncoin.issuer.distribution.service.PayoutRequestService;
import com.woncoin.issuer.report.controller.StrictUuidEditor;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.WebDataBinder;
import org.springframework.web.bind.annotation.InitBinder;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class PayoutRequestController {

  private final PayoutRequestService payoutRequestService;

  @InitBinder
  void canonicalUuidOnly(WebDataBinder binder) {
    binder.registerCustomEditor(UUID.class, new StrictUuidEditor());
  }

  @PostMapping("/api/v1/distributions/{id}/payout-requests")
  @ResponseStatus(HttpStatus.ACCEPTED)
  public PayoutRequestResponse request(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @PathVariable UUID id,
      @Valid @RequestBody PayoutRequest request) {
    return payoutRequestService.request(Long.parseLong(jwt.getSubject()), key, id, request);
  }
}
