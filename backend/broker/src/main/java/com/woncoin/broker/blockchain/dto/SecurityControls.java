package com.woncoin.broker.blockchain.dto;

import com.woncoin.broker.global.web.StrictJsonString;
import com.woncoin.common.validation.NoNullCharacter;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import tools.jackson.databind.annotation.JsonDeserialize;

public final class SecurityControls {

  private SecurityControls() {}

  public record IdentityRequest(@NotNull UUID accountId, @NotNull UUID verificationRecordId) {}

  public record RestrictionRequest(
      @NotNull UUID accountId,
      @NotNull RestrictionType restrictionType,
      @Pattern(regexp = "[1-9][0-9]{0,77}") @JsonDeserialize(using = StrictJsonString.class)
          String quantity,
      @NotBlank @NoNullCharacter @Size(max = 500) @JsonDeserialize(using = StrictJsonString.class)
          String reason,
      @NotNull @PositiveOrZero Long expectedVersion) {}

  public enum RestrictionType {
    FREEZE,
    UNFREEZE,
    FREEZE_PARTIAL,
    UNFREEZE_PARTIAL;

    public boolean requiresQuantity() {
      return this == FREEZE_PARTIAL || this == UNFREEZE_PARTIAL;
    }
  }

  public record TradingRequest(
      @NotBlank @NoNullCharacter @Size(max = 500) @JsonDeserialize(using = StrictJsonString.class)
          String reason,
      @NotNull @PositiveOrZero Long expectedVersion) {}

  public record Accepted(UUID operationId, String status) {}

  public record Details(UUID operationId, String status, String phase, String tradingStatus) {}
}
