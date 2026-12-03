package com.woncoin.broker.account.controller;

import com.woncoin.broker.account.dto.InvestorSetup.VerificationCreated;
import com.woncoin.broker.account.dto.InvestorSetup.VerificationRequest;
import com.woncoin.broker.account.dto.InvestorSetup.WalletBindingAccepted;
import com.woncoin.broker.account.dto.InvestorSetup.WalletBindingRequest;
import com.woncoin.broker.account.service.InvestorSetupService;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class InvestorSetupController {

  private final InvestorSetupService service;

  @PostMapping("/investors/{id}/verifications")
  @ResponseStatus(HttpStatus.CREATED)
  public VerificationCreated verify(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody VerificationRequest request) {
    return service.verify(jwt.getSubject(), key, id, request);
  }

  @PostMapping("/accounts/{id}/wallet-bindings")
  @ResponseStatus(HttpStatus.ACCEPTED)
  public WalletBindingAccepted bindWallet(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody WalletBindingRequest request) {
    return service.bindWallet(jwt.getSubject(), key, id, request);
  }
}
