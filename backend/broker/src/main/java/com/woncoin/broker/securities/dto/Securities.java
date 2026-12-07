package com.woncoin.broker.securities.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.woncoin.broker.global.web.StrictJsonString;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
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
      LifecycleStatus lifecycleStatus,
      TradingStatus tradingStatus,
      @Size(max = 100) String securityCode,
      @Size(max = 200) String name,
      Instant from,
      Instant until,
      @Min(0) Integer page,
      @Min(1) @Max(100) Integer size) {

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
      long version,
      Instant tradingOpenedAt,
      UUID closeoutId,
      String closeoutStatus,
      String issuedQuantity,
      String activeQuantity,
      String extinguishedQuantity,
      long holderCount) {
    @JsonProperty("_links")
    public Map<String, String> links() {
      String base = "/api/v1/securities/" + securityId;
      if (lifecycleStatus == LifecycleStatus.PREPARING) {
        return Map.of("registerChain", base + "/chain-registrations");
      }
      if (lifecycleStatus != LifecycleStatus.ISSUED) return Map.of();
      var links = new HashMap<String, String>();
      switch (tradingStatus) {
        case NOT_OPEN -> links.put("activate", base + "/trading-activations");
        case OPEN -> links.put("suspend", base + "/trading-suspensions");
        case SUSPENDED -> links.put("resume", base + "/trading-resumptions");
        case CLOSED -> {}
      }
      if (closeoutId == null) links.put("closeout", base + "/closeouts");
      return Map.copyOf(links);
    }
  }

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
