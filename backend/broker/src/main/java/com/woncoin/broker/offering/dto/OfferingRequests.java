package com.woncoin.broker.offering.dto;

import com.woncoin.broker.global.web.StrictJsonString;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;
import tools.jackson.databind.annotation.JsonDeserialize;

public final class OfferingRequests {

  private OfferingRequests() {}

  public record Create(
      @NotNull UUID applicationId,
      @NotBlank @Size(max = 200) @JsonDeserialize(using = StrictJsonString.class) String title,
      @NotNull
          @Pattern(regexp = "[1-9][0-9]{0,77}")
          @JsonDeserialize(using = StrictJsonString.class)
          String targetQuantity,
      @NotNull
          @Pattern(regexp = "[1-9][0-9]{0,18}")
          @JsonDeserialize(using = StrictJsonString.class)
          String unitPrice,
      @NotNull
          @Pattern(regexp = "[1-9][0-9]{0,77}")
          @JsonDeserialize(using = StrictJsonString.class)
          String subscriptionLimit,
      @NotNull @Min(10000) @Max(10000) Integer marginRateBps,
      @NotNull Instant opensAt,
      @NotNull Instant closesAt) {}

  public record Publish(@NotNull @PositiveOrZero Long expectedVersion) {}

  public record SubscriptionFilter(
      SubscriptionStatus status, @Min(0) Integer page, @Min(1) @Max(100) Integer size) {

    public SubscriptionFilter {
      page = page == null ? 0 : page;
      size = size == null ? 20 : size;
    }
  }

  public enum SubscriptionStatus {
    RECEIVED,
    VALID,
    INVALID,
    ALLOCATED,
    NOT_ALLOCATED,
    COMPLETED,
    CANCELLED
  }
}
