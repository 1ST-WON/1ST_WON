package com.woncoin.broker.blockchain.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class ChainHistory {
  private ChainHistory() {}

  public record Filter(
      UUID securityId,
      @Size(max = 64) String operationType,
      @Size(max = 32) String status,
      @Min(0) Integer page,
      @Min(1) @Max(100) Integer size) {
    public Filter {
      page = page == null ? 0 : page;
      size = size == null ? 20 : size;
    }
  }

  public record Item(
      UUID operationId,
      UUID securityId,
      String securityCode,
      String productName,
      String operationType,
      String phase,
      String status,
      Instant startedAt,
      long attemptCount) {}

  public record Page(List<Item> items, int page, int size, long totalCount) {}

  public record Detail(
      Item operation,
      String failureCode,
      List<OperationStatus.Step> steps,
      List<TransactionAttempt> attempts) {}

  public record Match(UUID operationId, UUID attemptId) {}
}
