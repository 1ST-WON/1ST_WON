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

public final class InvestorDistributions {

  private InvestorDistributions() {}

  public enum PaymentStatus {
    PENDING,
    PAID,
    ZERO_AMOUNT,
    FAILED
  }

  public record Detail(
      @NotNull UUID roundId,
      @NotNull Instant recordAt,
      @NotNull @Pattern(regexp = "(0|[1-9][0-9]{0,77})") String eligibleQuantity,
      @NotNull @Pattern(regexp = "(0|[1-9][0-9]{0,18})") String payableAmount,
      @NotNull PaymentStatus paymentStatus) {}

  public record Page(
      @NotNull List<@NotNull @Valid Detail> items,
      @NotNull @Min(0) Integer page,
      @NotNull @Min(1) @Max(100) Integer size,
      @NotNull @Min(0) Long totalCount) {}

  public record PageRequest(int page, int size) {
    public PageRequest {
      if (page < 0 || size < 1 || size > 100) {
        throw new BusinessException(CommonErrorCode.INVALID_INPUT);
      }
    }
  }
}
