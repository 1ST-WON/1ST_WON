package com.woncoin.common.architecture.fake.entity;

import jakarta.persistence.Entity;

@Entity
public class EqualsHashCodeEntity {

  @Override
  public boolean equals(Object other) {
    return this == other;
  }

  @Override
  public int hashCode() {
    return 1;
  }
}
