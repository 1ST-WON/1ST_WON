package com.woncoin.common.architecture.fake.entity;

import jakarta.persistence.Entity;

@Entity
public class ToStringEntity {

  @Override
  public String toString() {
    return "ToStringEntity";
  }
}
