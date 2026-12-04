package com.woncoin.issuer.integration.dto;

import com.woncoin.common.validation.NoNullCharacter;
import com.woncoin.issuer.global.json.StrictLongDeserializer;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;
import tools.jackson.databind.annotation.JsonDeserialize;

// sequence는 같은 reviewId 안에서 Broker가 1부터 1씩 올린다. 소수·숫자 문자열·지수 표기는 받지 않는다.
// reason은 받기만 하고 저장하지 않는다. 심사 의견은 Broker 원본을 내부 조회(CEO-007)로 읽는다.
public record ProjectReviewStatusChanged(
    @NotNull UUID reviewId,
    @NotNull UUID projectId,
    @NotNull @Positive @JsonDeserialize(using = StrictLongDeserializer.class) Long sequence,
    @NotNull ReviewStatus status,
    @Size(max = 2000) @NoNullCharacter String reason,
    @NotNull Instant changedAt) {

  public enum ReviewStatus {
    UNDER_REVIEW,
    SUPPLEMENT_REQUIRED,
    APPROVED,
    REJECTED
  }
}
