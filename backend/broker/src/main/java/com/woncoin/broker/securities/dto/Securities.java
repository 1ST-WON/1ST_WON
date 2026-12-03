package com.woncoin.broker.securities.dto;

import com.woncoin.broker.global.web.StrictJsonString;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import tools.jackson.databind.annotation.JsonDeserialize;

public final class Securities {

  private Securities() {}

  public record Create(
      @NotNull UUID offeringId,
      @NotBlank @Size(max = 100) @JsonDeserialize(using = StrictJsonString.class)
          String securityCode,
      @NotBlank @Size(max = 200) @JsonDeserialize(using = StrictJsonString.class) String name) {}

  public record Created(UUID securityId, LifecycleStatus lifecycleStatus, long version) {}

  public record Filter(
      LifecycleStatus lifecycleStatus, @Min(0) Integer page, @Min(1) @Max(100) Integer size) {

    public Filter {
      page = page == null ? 0 : page;
      size = size == null ? 20 : size;
    }
  }

  public record Detail(
      UUID securityId,
      String securityCode,
      String name,
      LifecycleStatus lifecycleStatus,
      TradingStatus tradingStatus,
      long version) {}

  public record Page(List<Detail> items, int page, int size, long totalCount) {}

  public enum LifecycleStatus {
    PREPARING,
    READY_FOR_ISSUANCE,
    ISSUING,
    ISSUED,
    CLOSING,
    REDEEMING,
    EXTINGUISHED,
    CANCELLED
  }

  public enum TradingStatus {
    NOT_OPEN,
    OPEN,
    SUSPENDED,
    CLOSED
  }
}
