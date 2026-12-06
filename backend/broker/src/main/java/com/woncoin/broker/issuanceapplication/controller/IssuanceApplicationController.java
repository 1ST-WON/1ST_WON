package com.woncoin.broker.issuanceapplication.controller;

import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.ContractRequest;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.ContractResult;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.DecisionRequest;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.DetailView;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.Item;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.Page;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.Status;
import com.woncoin.broker.issuanceapplication.service.IssuanceApplicationService;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/issuance-applications")
@RequiredArgsConstructor
public class IssuanceApplicationController {
  private final IssuanceApplicationService service;

  @GetMapping
  public Page list(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(required = false) Status status,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size,
      @RequestParam(defaultValue = "false") boolean includeProject) {
    return service.list(jwt.getSubject(), status, page, size, includeProject);
  }

  @GetMapping("/{id}")
  public DetailView detail(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestParam(defaultValue = "false") boolean includeProject) {
    return service.detail(jwt.getSubject(), id, includeProject);
  }

  @PostMapping("/{id}/decisions")
  public Item decide(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody DecisionRequest input) {
    return service.decide(jwt.getSubject(), id, key, input);
  }

  @PostMapping("/{id}/contracts")
  @ResponseStatus(HttpStatus.CREATED)
  public ContractResult registerContract(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody ContractRequest input) {
    return service.registerContract(jwt.getSubject(), id, key, input);
  }
}
