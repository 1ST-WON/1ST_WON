package com.woncoin.broker.distribution.controller;

import com.woncoin.broker.distribution.service.DistributionReadService;
import com.woncoin.common.mts.InvestorDistributions.Detail;
import com.woncoin.common.mts.InvestorDistributions.Page;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/internal/mts/distributions")
@RequiredArgsConstructor
public class DistributionReadController {

  private final DistributionReadService service;

  @GetMapping
  public Page list(
      @RequestHeader("X-Mts-User-Id") long actor,
      @RequestParam(required = false) UUID securityId,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size) {
    return service.list(actor, securityId, page, size);
  }

  @GetMapping("/{id}")
  public Detail detail(
      @RequestHeader("X-Mts-User-Id") long actor,
      @PathVariable UUID id,
      @RequestParam(required = false) UUID securityId) {
    return service.detail(actor, id, securityId);
  }
}
