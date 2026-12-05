package com.woncoin.issuer.issuance.dto;

import com.woncoin.common.validation.NoNullCharacter;
import com.woncoin.issuer.global.json.StrictLongDeserializer;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.annotation.JsonDeserialize;

public record ContractRejectionRequest(
    @NotNull @PositiveOrZero @JsonDeserialize(using = StrictLongDeserializer.class) Long version,
    @Size(min = 1, max = 500) @NoNullCharacter String reason) {

  @AssertTrue
  public boolean isReasonNotBlank() {
    return reason == null || !reason.isBlank();
  }
}
