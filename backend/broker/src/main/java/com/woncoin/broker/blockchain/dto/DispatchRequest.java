package com.woncoin.broker.blockchain.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.ExpectedSettlement;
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
    REDEEM,
    RESTRICT,
    SUSPEND_TRADING,
    RESUME_TRADING
  }

  public record Call(
      Phase phase,
      Role role,
      UUID walletBindingId,
      String target,
      String data,
      @JsonInclude(JsonInclude.Include.NON_NULL) ExpectedSettlement settlement) {

    public Call(Phase phase, Role role, UUID walletBindingId, String target, String data) {
      this(phase, role, walletBindingId, target, data, null);
    }
  }
}
