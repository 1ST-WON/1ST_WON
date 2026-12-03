package com.woncoin.broker.blockchain.service;

import com.fasterxml.jackson.annotation.JsonFormat;
import java.math.BigInteger;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.stereotype.Component;

@Component
public class SettlementSigningGuard {

  public Decision evaluate(
      ExpectedSettlement expected, String signerAddress, Supplier<CurrentState> reload) {
    if (!same(expected.operatorAddress(), signerAddress)) {
      return Decision.WRONG_SIGNER;
    }
    CurrentState state = reload.get();
    if (!state.tradingPermitted()) {
      return Decision.TRADING_RESTRICTED;
    }
    if (!same(expected.tokenAddress(), state.tokenAddress())
        || !same(expected.settlementAddress(), state.settlementAddress())) {
      return Decision.CONTRACT_CHANGED;
    }
    if (!matches(expected.seller(), state.seller()) || !matches(expected.buyer(), state.buyer())) {
      return Decision.BINDING_CHANGED;
    }
    if (!same(state.seller().blockHash(), state.buyer().blockHash())) {
      return Decision.INCONSISTENT_BLOCK;
    }
    if (!state.seller().verified() || !state.buyer().verified()) {
      return Decision.INELIGIBLE;
    }
    if (state.seller().restricted() || state.buyer().restricted()) {
      return Decision.TRADING_RESTRICTED;
    }
    return state.allowance().compareTo(expected.quantity()) >= 0
        ? Decision.ALLOW
        : Decision.INSUFFICIENT_ALLOWANCE;
  }

  private boolean matches(Binding expected, Eligibility actual) {
    return expected.id().equals(actual.binding().id())
        && same(expected.address(), actual.binding().address());
  }

  private boolean same(String expected, String actual) {
    return expected != null && expected.equalsIgnoreCase(actual);
  }

  public enum Decision {
    ALLOW,
    WRONG_SIGNER,
    CONTRACT_CHANGED,
    BINDING_CHANGED,
    INCONSISTENT_BLOCK,
    INELIGIBLE,
    TRADING_RESTRICTED,
    INSUFFICIENT_ALLOWANCE
  }

  public record Binding(UUID id, String address) {}

  public record Eligibility(
      Binding binding, String blockHash, boolean verified, boolean restricted) {}

  public record ExpectedSettlement(
      String operatorAddress,
      String tokenAddress,
      String settlementAddress,
      Binding seller,
      Binding buyer,
      @JsonFormat(shape = JsonFormat.Shape.STRING) BigInteger quantity) {}

  public record CurrentState(
      String tokenAddress,
      String settlementAddress,
      Eligibility seller,
      Eligibility buyer,
      boolean tradingPermitted,
      BigInteger allowance) {}
}
