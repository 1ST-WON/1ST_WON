package com.woncoin.broker.blockchain.dto;

import java.util.List;
import java.util.UUID;

public record DispatchRequest(
    UUID securityId, String operationType, UUID businessId, String workKey, List<Call> calls) {
  public enum Role {
    OPERATOR,
    INVESTOR
  }

  public enum Phase {
    REGISTER,
    APPROVE_ALLOWANCE,
    UNPAUSE,
    ISSUE,
    TRANSFER,
    PAUSE,
    REDEEM
  }

  public record Call(Phase phase, Role role, UUID walletBindingId, String target, String data) {}
}
