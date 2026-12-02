package com.woncoin.broker.trading.dto;

import com.woncoin.broker.global.web.StrictJsonString;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;
import tools.jackson.databind.annotation.JsonDeserialize;

public final class TradingActivation {

  private TradingActivation() {}

  public record Request(
      @NotBlank @Size(max = 200) @JsonDeserialize(using = StrictJsonString.class)
          String supportReference,
      @NotNull @PositiveOrZero Long expectedVersion) {}

  public record Response(UUID securityId, String status, Instant openedAt) {}
}
