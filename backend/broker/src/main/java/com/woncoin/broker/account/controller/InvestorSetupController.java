package com.woncoin.broker.account.controller;

import com.woncoin.broker.account.dto.InvestorOnboarding.Account;
import com.woncoin.broker.account.dto.InvestorOnboarding.Filter;
import com.woncoin.broker.account.dto.InvestorOnboarding.Page;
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
import org.springframework.web.bind.WebDataBinder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.InitBinder;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ExtendedServletRequestDataBinder;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class InvestorSetupController {

  private final InvestorSetupService service;

  @InitBinder("filter")
  void queryParametersOnly(WebDataBinder binder) {
    ((ExtendedServletRequestDataBinder) binder).setHeaderPredicate(name -> false);
    binder.setFieldDefaultPrefix(null);
    binder.setFieldMarkerPrefix(null);
  }

  @GetMapping("/investor-onboarding/accounts")
  public Page accounts(@AuthenticationPrincipal Jwt jwt, @Valid @ModelAttribute Filter filter) {
    return service.accounts(jwt.getSubject(), filter);
  }

  @GetMapping("/investor-onboarding/accounts/{id}")
  public Account account(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestParam(required = false) UUID securityId) {
    return service.account(jwt.getSubject(), id, securityId);
  }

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
