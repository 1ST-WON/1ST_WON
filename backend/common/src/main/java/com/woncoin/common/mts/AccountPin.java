package com.woncoin.common.mts;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import tools.jackson.databind.annotation.JsonDeserialize;

public record AccountPin(
    @NotNull
        @Pattern(regexp = "[0-9]{4}")
        @JsonDeserialize(using = InvestorReadiness.TextValue.class)
        String accountPin) {

  @Override
  public String toString() {
    return "AccountPin[accountPin=****]";
  }
}
