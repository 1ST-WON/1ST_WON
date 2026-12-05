package com.woncoin.issuer.offering.controller;

import com.woncoin.issuer.offering.dto.SubscriptionTrends.Granularity;
import com.woncoin.issuer.offering.dto.SubscriptionTrends.TrendResponse;
import com.woncoin.issuer.offering.service.SubscriptionTrendService;
import com.woncoin.issuer.report.controller.StrictUuidEditor;
import java.time.Instant;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.WebDataBinder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.InitBinder;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class SubscriptionTrendController {

  private final SubscriptionTrendService subscriptionTrendService;

  @InitBinder
  void canonicalUuidOnly(WebDataBinder binder) {
    binder.registerCustomEditor(UUID.class, new StrictUuidEditor());
  }

  // 단위는 DAY 하나뿐이다. 다른 값은 형 변환 실패(400)가 된다.
  @GetMapping("/api/v1/offerings/{id}/subscription-trends")
  public TrendResponse trends(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestParam(required = false) Instant from,
      @RequestParam(required = false) Instant to,
      @RequestParam(required = false) Granularity granularity) {
    return subscriptionTrendService.trends(Long.parseLong(jwt.getSubject()), id, from, to);
  }
}
