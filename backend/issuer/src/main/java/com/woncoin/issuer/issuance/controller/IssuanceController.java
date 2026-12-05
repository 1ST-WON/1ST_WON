package com.woncoin.issuer.issuance.controller;

import com.woncoin.issuer.issuance.dto.Contract;
import com.woncoin.issuer.issuance.dto.ContractAcceptanceRequest;
import com.woncoin.issuer.issuance.dto.ContractRejectionRequest;
import com.woncoin.issuer.issuance.dto.ContractRejectionResponse;
import com.woncoin.issuer.issuance.dto.IssuanceApplicationRequest;
import com.woncoin.issuer.issuance.dto.IssuanceApplicationResponse;
import com.woncoin.issuer.issuance.service.ContractService;
import com.woncoin.issuer.issuance.service.IssuanceApplicationService;
import com.woncoin.issuer.report.controller.StrictUuidEditor;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.WebDataBinder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.InitBinder;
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
public class IssuanceController {

  private final IssuanceApplicationService issuanceApplicationService;
  private final ContractService contractService;

  @InitBinder
  void canonicalUuidOnly(WebDataBinder binder) {
    binder.registerCustomEditor(UUID.class, new StrictUuidEditor());
  }

  @PostMapping("/projects/{id}/issuance-applications")
  @ResponseStatus(HttpStatus.CREATED)
  public IssuanceApplicationResponse apply(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @PathVariable UUID id,
      @Valid @RequestBody IssuanceApplicationRequest request) {
    return issuanceApplicationService.apply(Long.parseLong(jwt.getSubject()), key, id, request);
  }

  @GetMapping("/projects/{id}/contracts")
  public Contract contract(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return contractService.current(Long.parseLong(jwt.getSubject()), id);
  }

  @PostMapping("/contracts/{id}/acceptances")
  @ResponseStatus(HttpStatus.ACCEPTED)
  public Contract accept(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @PathVariable UUID id,
      @Valid @RequestBody ContractAcceptanceRequest request) {
    return contractService.accept(Long.parseLong(jwt.getSubject()), key, id, request);
  }

  @PostMapping("/contracts/{id}/rejections")
  @ResponseStatus(HttpStatus.ACCEPTED)
  public ContractRejectionResponse reject(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @PathVariable UUID id,
      @Valid @RequestBody ContractRejectionRequest request) {
    return contractService.reject(Long.parseLong(jwt.getSubject()), key, id, request);
  }
}
