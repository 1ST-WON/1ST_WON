package com.woncoin.broker.securities.controller;

import com.woncoin.broker.securities.dto.Securities.Create;
import com.woncoin.broker.securities.dto.Securities.Created;
import com.woncoin.broker.securities.dto.Securities.Detail;
import com.woncoin.broker.securities.dto.Securities.Filter;
import com.woncoin.broker.securities.dto.Securities.Page;
import com.woncoin.broker.securities.service.SecurityService;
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
@RequestMapping("/api/v1/securities")
@RequiredArgsConstructor
public class SecurityController {

  private final SecurityService service;

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public Created create(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody Create request) {
    return service.create(jwt.getSubject(), key, request);
  }

  @GetMapping
  public Page list(@AuthenticationPrincipal Jwt jwt, @Valid @ModelAttribute Filter filter) {
    return service.list(jwt.getSubject(), filter);
  }

  @GetMapping("/{id}")
  public Detail get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return service.get(jwt.getSubject(), id);
  }
}
