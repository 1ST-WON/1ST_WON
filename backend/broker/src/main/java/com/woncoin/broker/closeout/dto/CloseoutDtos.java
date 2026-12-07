package com.woncoin.broker.closeout.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class CloseoutDtos {
  private CloseoutDtos() {}

  public record Start(@NotNull @PositiveOrZero Long expectedVersion) {}

  public record Approve(@NotNull @Pattern(regexp = "0x[0-9a-fA-F]{64}") String txHash) {}

  public record Status(
      UUID closeoutId,
      String status,
      List<String> blockers,
      String statementHash,
      List<UUID> operations) {
    @JsonProperty(value = "_links", access = JsonProperty.Access.READ_ONLY)
    public Map<String, String> links() {
      String base = "/api/v1/closeouts/" + closeoutId;
      if ("WAITING_APPROVAL".equals(status)) {
        return Map.of("manifest", base + "/manifest", "approve", base + "/owner-approvals");
      }
      return statementHash == null ? Map.of() : Map.of("manifest", base + "/manifest");
    }
  }

  public record Approval(UUID closeoutId, String status, String ownerApprovalTxHash) {}

  public record Manifest(
      String workKey,
      String tokenAddress,
      String approvedTotal,
      List<String> addresses,
      List<String> amounts,
      String statementHash) {}
}
