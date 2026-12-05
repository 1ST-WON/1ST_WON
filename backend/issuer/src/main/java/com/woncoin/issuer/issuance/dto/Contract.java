package com.woncoin.issuer.issuance.dto;

import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.util.UUID;

// Broker 응답을 그대로 돌려주는 계약이다. terms는 Broker에 조건 본문 컬럼이 생기기 전까지 null이다.
public record Contract(
    @NotNull UUID contractId,
    @NotNull Long version,
    String terms,
    @NotNull String status,
    Instant acceptedAt) {

  public static final String PROPOSED = "PROPOSED";

  public boolean isCurrentProposal(UUID id, long expectedVersion) {
    return contractId.equals(id) && PROPOSED.equals(status) && version == expectedVersion;
  }
}
