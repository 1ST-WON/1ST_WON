package com.woncoin.broker.blockchain.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.woncoin.broker.global.web.StrictJsonString;
import com.woncoin.common.validation.NoNullCharacter;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import tools.jackson.databind.annotation.JsonDeserialize;

public final class SecurityControls {

  private SecurityControls() {}

  public record IdentityRequest(@NotNull UUID accountId, @NotNull UUID verificationRecordId) {}

  public enum IdentityStatus {
    PENDING,
    REGISTERED,
    VERIFIED,
    FAILED,
    REVOKED
  }

  public record IdentityRegistrationFilter(
      IdentityStatus status, @Min(0) Integer page, @Min(1) @Max(100) Integer size) {

    public IdentityRegistrationFilter {
      page = page == null ? 0 : page;
      size = size == null ? 20 : size;
    }
  }

  public record IdentityRegistration(
      UUID accountId,
      IdentityStatus status,
      @JsonInclude(JsonInclude.Include.ALWAYS) Instant verifiedAt) {}

  public record IdentityRegistrationPage(
      List<IdentityRegistration> items, int page, int size, long totalCount) {}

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
