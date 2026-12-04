package com.woncoin.broker.trading.service;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class TradeAmounts {
  static final BigDecimal MAX_WON = new BigDecimal("9999999999999999999");

  private TradeAmounts() {}

  public static BigDecimal fee(BigDecimal gross, int basisPoints) {
    return gross
        .multiply(BigDecimal.valueOf(basisPoints))
        .movePointLeft(4)
        .setScale(0, RoundingMode.DOWN);
  }
}
