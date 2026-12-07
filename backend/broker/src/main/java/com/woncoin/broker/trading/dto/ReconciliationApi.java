package com.woncoin.broker.trading.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.woncoin.broker.global.web.StrictJsonString;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Map;
import java.util.UUID;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.annotation.JsonDeserialize;

public final class ReconciliationApi {
  private ReconciliationApi() {}

  public enum CaseStatus {
    OPEN,
    INVESTIGATING,
    RETRY_PENDING,
    RESOLVED,
    ON_HOLD
  }

  public record Filter(
      CaseStatus status,
      @Pattern(regexp = "0x[0-9a-fA-F]{64}") String txHash,
      @Min(0) Integer page,
      @Min(1) @Max(100) Integer size) {
    public Filter {
      page = page == null ? 0 : page;
      size = size == null ? 20 : size;
    }
  }

  public record Case(
      UUID caseId,
      CaseStatus status,
      JsonNode mismatchDetails,
      UUID operationId,
      String action,
      String differenceCode,
      String operationType,
      UUID securityId,
      String securityCode,
      @JsonProperty("_links") Map<String, String> links) {}

  public record Retry(
      @NotBlank @Size(max = 1000) @JsonDeserialize(using = StrictJsonString.class) String reason) {}
}
