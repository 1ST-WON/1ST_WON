package com.woncoin.issuer.project.dto;

import java.util.List;
import java.util.UUID;

public record BrokerProjectResponse(
    UUID projectId,
    UUID companyId,
    String name,
    String summary,
    String fundingPurpose,
    String businessCost) {
  public record NamesList(List<BrokerProjectNames> items) {}
}
