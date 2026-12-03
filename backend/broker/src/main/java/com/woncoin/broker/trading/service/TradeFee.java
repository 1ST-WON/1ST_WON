package com.woncoin.broker.trading.service;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class TradeFee {

  private TradeFee() {}

  public static BigDecimal calculate(BigDecimal gross, int feeRateBps) {
    return gross
        .multiply(BigDecimal.valueOf(feeRateBps))
        .movePointLeft(4)
        .setScale(0, RoundingMode.DOWN);
  }
}
