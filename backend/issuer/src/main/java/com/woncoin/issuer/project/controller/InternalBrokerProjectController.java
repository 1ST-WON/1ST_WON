package com.woncoin.issuer.project.controller;

import com.woncoin.issuer.project.dto.BrokerProjectResponse;
import com.woncoin.issuer.project.service.ProjectService;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/internal/broker/projects")
@RequiredArgsConstructor
public class InternalBrokerProjectController {
  private final ProjectService projects;

  @GetMapping
  public BrokerProjectResponse.NamesList list(@RequestParam List<UUID> ids) {
    return projects.namesForBroker(ids);
  }

  @GetMapping("/{id}")
  public BrokerProjectResponse get(@PathVariable UUID id) {
    return projects.detailForBroker(id);
  }
}
