package com.woncoin.broker.integration.controller;

import com.woncoin.broker.integration.dto.IssuerEvents.Request;
import com.woncoin.broker.integration.dto.IssuerEvents.Response;
import com.woncoin.broker.integration.service.IssuerEventService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class IssuerEventController {
  private final IssuerEventService events;

  @PostMapping("/api/v1/internal/issuer/events")
  public Response receive(@Valid @RequestBody Request request) {
    return events.receive(request);
  }
}
