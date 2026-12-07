package com.woncoin.broker.trading.dto;

import com.woncoin.broker.global.web.StrictJsonString;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import tools.jackson.databind.annotation.JsonDeserialize;

public final class ExecutionApi {

  private ExecutionApi() {}

  public record Request(
      @NotBlank @Size(max = 255) @JsonDeserialize(using = StrictJsonString.class) String tradeId,
      @NotNull UUID securityId,
      @NotNull UUID buyOrderId,
      @NotNull UUID sellOrderId,
      @NotNull
          @Pattern(regexp = "[1-9][0-9]{0,77}")
          @JsonDeserialize(using = StrictJsonString.class)
          String quantity,
      @NotNull
          @Pattern(regexp = "[1-9][0-9]{0,18}")
          @JsonDeserialize(using = StrictJsonString.class)
          String price,
      @NotNull Instant executedAt) {

    public Request {
      if (executedAt != null) {
        executedAt = executedAt.truncatedTo(ChronoUnit.MICROS);
      }
    }
  }

  public record Status(
      String tradeId,
      String status,
      String chainStatus,
      String cashStatus,
      String ledgerStatus,
      String txHash) {}

  public record PageFilter(UUID accountId, @Min(0) Integer page, @Min(1) @Max(100) Integer size) {
    public PageFilter {
      page = page == null ? 0 : page;
      size = size == null ? 20 : size;
    }
  }

  public record HistoryFilter(
      UUID accountId,
      EntryType eventType,
      Instant from,
      Instant to,
      @Min(0) Integer page,
      @Min(1) @Max(100) Integer size) {
    public HistoryFilter {
      page = page == null ? 0 : page;
      size = size == null ? 20 : size;
    }
  }

  public enum EntryType {
    ISSUE,
    BUY,
    SELL,
    BURN
  }

  public record Position(UUID accountId, String confirmedQuantity, String reservedQuantity) {}

  public record RightsEvent(
      UUID eventId, String signedQuantityDelta, String txHash, Instant recordedAt) {}

  public record Page<T>(List<T> items, int page, int size, long totalCount) {}

  public record StaffFilter(
      UUID orderId,
      @Size(max = 255) String tradeId,
      @Size(max = 100) String securityCode,
      @Size(max = 200) String productName,
      Instant from,
      Instant until,
      @Min(0) Integer page,
      @Min(1) @Max(100) Integer size) {
    public StaffFilter {
      page = page == null ? 0 : page;
      size = size == null ? 20 : size;
    }
  }

  public record StaffExecution(
      String tradeId,
      UUID securityId,
      String securityCode,
      String productName,
      UUID buyAccountId,
      UUID sellAccountId,
      UUID operationId,
      String quantity,
      String price,
      Instant executedAt,
      Instant settledAt,
      String grossAmount,
      String buyFee,
      String sellFee,
      String buyerDebit,
      String sellerCredit,
      String status,
      String chainStatus,
      String cashStatus,
      String ledgerStatus,
      String txHash,
      Instant finalizedAt) {}

  public record InvestorExecution(
      String tradeId,
      String quantity,
      String price,
      Instant executedAt,
      String cashStatus,
      String rightsTransferStatus,
      String ledgerStatus) {}

  public enum ExecutionStatus {
    PENDING,
    PROCESSING,
    COMPLETED,
    FAILED,
    ON_HOLD
  }
}
