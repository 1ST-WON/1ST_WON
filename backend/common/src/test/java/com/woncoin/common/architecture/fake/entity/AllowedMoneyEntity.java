package com.woncoin.common.architecture.fake.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import java.math.BigDecimal;
import java.math.BigInteger;

@Entity
public class AllowedMoneyEntity {

  @Id private long id;
  private String amount;
  private BigDecimal price;
  private BigInteger balance;
  private FeeStatus operatorFeeStatus;

  public enum FeeStatus {
    PAID
  }
}
