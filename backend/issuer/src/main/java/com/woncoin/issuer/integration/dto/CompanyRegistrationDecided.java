package com.woncoin.issuer.integration.dto;

import com.woncoin.common.validation.NoNullCharacter;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

// requestedAt은 Issuer가 승인 요청 편지에 실어 보낸 값을 Broker가 그대로 돌려준 것이다.
public record CompanyRegistrationDecided(
    @NotNull UUID companyId,
    @NotNull Decision decision,
    @Size(max = 2000) @NoNullCharacter String reason,
    @NotNull Instant decidedAt,
    @NotNull Instant requestedAt) {

  public enum Decision {
    APPROVED,
    REJECTED
  }

  @AssertTrue
  public boolean isReasonGivenWhenRejected() {
    return decision != Decision.REJECTED || (reason != null && !reason.isBlank());
  }
}
