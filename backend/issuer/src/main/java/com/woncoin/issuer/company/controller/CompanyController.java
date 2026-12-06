package com.woncoin.issuer.company.controller;

import com.woncoin.issuer.company.dto.CompanyListResponse;
import com.woncoin.issuer.company.dto.CompanyRegistrationResponse;
import com.woncoin.issuer.company.dto.CompanyRegistrationStatusResponse;
import com.woncoin.issuer.company.dto.CreateCompanyRequest;
import com.woncoin.issuer.company.dto.RegistrationRequestResponse;
import com.woncoin.issuer.company.service.CompanyService;
import com.woncoin.issuer.global.paging.PageCondition;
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
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ExtendedServletRequestDataBinder;

@RestController
@RequestMapping("/api/v1/companies")
@RequiredArgsConstructor
public class CompanyController {

  private final CompanyService companyService;

  // @ModelAttribute는 같은 이름의 헤더와 !·_ 접두사 파라미터도 바인딩한다. 페이지 조건은 그 이름의 쿼리 파라미터에서만 받는다.
  @InitBinder("pageCondition")
  void queryParametersOnly(WebDataBinder binder) {
    ((ExtendedServletRequestDataBinder) binder).setHeaderPredicate(name -> false);
    binder.setFieldDefaultPrefix(null);
    binder.setFieldMarkerPrefix(null);
  }

  @GetMapping
  public CompanyListResponse list(
      @AuthenticationPrincipal Jwt jwt, @Valid @ModelAttribute PageCondition condition) {
    return companyService.list(Long.parseLong(jwt.getSubject()), condition);
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public CompanyRegistrationResponse register(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody CreateCompanyRequest request) {
    return companyService.register(Long.parseLong(jwt.getSubject()), key, request);
  }

  @GetMapping("/{companyId}/registration")
  public CompanyRegistrationStatusResponse registration(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID companyId) {
    return companyService.registration(Long.parseLong(jwt.getSubject()), companyId);
  }

  @PostMapping("/{companyId}/registration-requests")
  @ResponseStatus(HttpStatus.ACCEPTED)
  public RegistrationRequestResponse requestRegistration(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @PathVariable UUID companyId) {
    return companyService.requestRegistration(Long.parseLong(jwt.getSubject()), key, companyId);
  }
}
