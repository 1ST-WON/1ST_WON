package com.woncoin.issuer.company.controller;

import com.woncoin.issuer.company.dto.CompanyRegistrationResponse;
import com.woncoin.issuer.company.dto.CreateCompanyRequest;
import com.woncoin.issuer.company.service.CompanyService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/companies")
@RequiredArgsConstructor
public class CompanyController {

  private final CompanyService companyService;

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public CompanyRegistrationResponse register(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody CreateCompanyRequest request) {
    return companyService.register(Long.parseLong(jwt.getSubject()), key, request);
  }
}
