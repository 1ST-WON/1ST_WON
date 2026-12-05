package com.woncoin.issuer.offering.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.List;

// 칸 경계와 누적값은 Broker가 공모 시작일 기준으로 정해 준다. Issuer는 그중 보여 줄 범위만 고르고 값은 바꾸지 않는다.
public final class SubscriptionTrends {
  private SubscriptionTrends() {}

  public enum Granularity {
    DAY
  }

  public record TrendPoint(
      @NotNull Instant bucketAt,
      @NotNull @Pattern(regexp = "0|[1-9][0-9]*") String cumulativeQuantity,
      @NotNull @Pattern(regexp = "0|[1-9][0-9]*") String cumulativeAmount) {}

  public record BrokerTrend(Instant opensAt, @NotNull List<@NotNull @Valid TrendPoint> items) {}

  public record TrendResponse(List<TrendPoint> items) {}
}
