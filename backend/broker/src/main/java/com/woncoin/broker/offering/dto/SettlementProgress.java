package com.woncoin.broker.offering.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.woncoin.broker.offering.dto.SettlementDtos.Allocation;
import com.woncoin.broker.offering.dto.SettlementDtos.Payment;
import com.woncoin.broker.offering.dto.SettlementDtos.Registration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

public record SettlementProgress(
    UUID securityId,
    String subscriptionStatus,
    String subscriptionCount,
    String requestedQuantity,
    Allocation allocation,
    Payment payment,
    Registration registration,
    String registrationReference,
    Issuance issuance,
    Payout payout,
    @JsonProperty("_links") @JsonInclude(JsonInclude.Include.NON_EMPTY) Map<String, Action> links) {

  public record Issuance(
      UUID issuanceId,
      String status,
      String ledgerStatus,
      Instant issuedAt,
      Instant reconciledAt) {}

  public record Payout(
      UUID fundingPayoutId,
      String grossAmount,
      String feeAmount,
      String paidAmount,
      String status) {}

  public record Action(String method, String href) {}
}
