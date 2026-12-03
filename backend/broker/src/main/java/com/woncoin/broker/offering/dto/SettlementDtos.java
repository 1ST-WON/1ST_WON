package com.woncoin.broker.offering.dto;

import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.UUID;

public final class SettlementDtos {
  private SettlementDtos() {}

  public record Allocate(@NotNull @PositiveOrZero Long expectedVersion) {}

  public record Settle(@NotNull UUID allocationRunId) {}

  public record Register(@NotNull UUID paymentSettlementId) {}

  public enum Decision {
    APPROVED,
    REJECTED
  }

  public record Decide(
      @NotNull Decision decision,
      @NotBlank @Size(max = 255) String externalReference,
      @Pattern(regexp = "0|[1-9][0-9]{0,77}") String approvedQuantity) {}

  public record Funding(@NotNull UUID issuanceId) {}

  public record Distribute(
      @NotNull UUID reportId,
      @NotNull Instant recordAt,
      @NotBlank String timezone,
      @NotNull @Pattern(regexp = "0|[1-9][0-9]{0,18}") String distributableAmount) {}

  public record Allocation(
      UUID allocationRunId, String validQuantity, String allocatedTotal, String status) {}

  public record Payment(
      UUID settlementId, String validPaidQuantity, String refundedAmount, String status) {}

  public record Registration(UUID registrationId, String status, String approvedQuantity) {}

  public record Payout(UUID fundingPayoutId, String payableAmount, String status) {}

  public record Distribution(UUID roundId, UUID snapshotId, String status, String issuerAmount) {}
}
