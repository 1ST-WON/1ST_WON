package com.woncoin.common.mts;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class PublicOfferings {

  private PublicOfferings() {}

  public enum Status {
    DRAFT,
    FILING_PENDING,
    FILING_APPROVED,
    PUBLISHED,
    OPEN,
    CLOSED,
    ALLOCATED,
    PAYMENT_CONFIRMED,
    COMPLETED,
    CANCELLED
  }

  public record Filter(Status status, int page, int size) {
    public Filter {
      if (page < 0 || size < 1 || size > 100) {
        throw new BusinessException(CommonErrorCode.INVALID_INPUT);
      }
    }
  }

  public record Offering(
      @NotNull UUID offeringId,
      @NotNull String title,
      @NotNull @Pattern(regexp = "[1-9][0-9]{0,18}") String unitPrice,
      @NotNull @Pattern(regexp = "[1-9][0-9]{0,77}") String targetQuantity,
      String riskSummary,
      @NotNull @Min(0) Integer disclosureVersion,
      @NotNull Instant opensAt,
      @NotNull Instant closesAt) {}

  public record Page(
      @NotNull List<@NotNull @Valid Offering> items,
      @NotNull @Min(0) Integer page,
      @NotNull @Min(1) @Max(100) Integer size,
      @NotNull @Min(0) Long totalCount) {}
}
