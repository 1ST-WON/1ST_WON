package com.woncoin.issuer.integration.dto;

import com.woncoin.common.validation.NoNullCharacter;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;

// reason은 받기만 하고 저장하지 않는다. 반려·취소 사유는 Broker 원본에 있다.
public record IssuanceApplicationDecided(
    @NotNull UUID applicationId,
    @NotNull UUID projectId,
    @NotNull Decision decision,
    @Size(max = 2000) @NoNullCharacter String reason,
    @NotNull Instant decidedAt) {

  public enum Decision {
    APPROVED,
    REJECTED,
    CANCELLED
  }

  @AssertTrue
  public boolean isReasonGivenUnlessApproved() {
    return decision == null
        || decision == Decision.APPROVED
        || (reason != null && !reason.isBlank());
  }
}
