package com.woncoin.issuer.distribution.dto;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;

// Broker 분배 회차 단건 응답이다. 지급 요청 전에 상태와 버전만 확인한다.
public record DistributionRound(
    @NotNull UUID roundId, @NotNull String status, @NotNull Long version) {

  private static final String CONFIRMED = "CONFIRMED";

  public boolean isPayable(long expectedVersion) {
    return CONFIRMED.equals(status) && version == expectedVersion;
  }
}
