package com.woncoin.broker.issuance.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import java.util.UUID;

public final class IssuanceDtos {
  private IssuanceDtos() {}

  public record Create(@NotNull UUID registrationId, @NotNull UUID allocationRunId) {}

  public record Approve(@NotNull @Pattern(regexp = "0x[0-9a-fA-F]{64}") String txHash) {}

  public record Status(
      UUID issuanceId,
      String approvedTotal,
      String allocationHash,
      String phase,
      List<UUID> operationIds,
      String ledgerStatus) {}

  public record Approval(UUID issuanceId, String status, String ownerApprovalTxHash) {}

  public record Manifest(
      String workKey,
      String tokenAddress,
      String approvedTotal,
      List<String> addresses,
      List<String> amounts,
      String allocationHash) {}
}
