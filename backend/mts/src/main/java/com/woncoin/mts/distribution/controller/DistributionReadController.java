package com.woncoin.mts.distribution.controller;

import com.woncoin.common.mts.InvestorDistributions.Detail;
import com.woncoin.common.mts.InvestorDistributions.Page;
import com.woncoin.mts.distribution.service.DistributionReadService;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/distributions")
@RequiredArgsConstructor
public class DistributionReadController {

  private final DistributionReadService service;

  @GetMapping
  public Page list(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(required = false) UUID securityId,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size) {
    return service.list(Long.parseLong(jwt.getSubject()), securityId, page, size);
  }

  @GetMapping("/{id}")
  public Detail detail(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestParam(required = false) UUID securityId) {
    return service.detail(Long.parseLong(jwt.getSubject()), id, securityId);
  }
}
