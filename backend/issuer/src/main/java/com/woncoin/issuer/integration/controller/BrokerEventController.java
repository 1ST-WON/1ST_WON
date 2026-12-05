package com.woncoin.issuer.integration.controller;

import com.woncoin.issuer.integration.dto.BrokerEventRequest;
import com.woncoin.issuer.integration.dto.BrokerEventResponse;
import com.woncoin.issuer.integration.service.BrokerEventService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

// Broker 전달기만 부르는 내부 경로다. 서비스 토큰 확인은 BrokerEventSecurityConfig가 한다.
@RestController
@RequestMapping("/api/v1/internal/broker/events")
@RequiredArgsConstructor
public class BrokerEventController {

  private final BrokerEventService brokerEventService;

  @PostMapping
  public BrokerEventResponse receive(@Valid @RequestBody BrokerEventRequest request) {
    return brokerEventService.receive(request);
  }
}
