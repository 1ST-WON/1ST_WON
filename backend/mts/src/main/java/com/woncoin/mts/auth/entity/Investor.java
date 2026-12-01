package com.woncoin.mts.auth.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "investors", schema = "mts")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Investor {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "user_id", nullable = false, unique = true)
  private Long userId;

  @Column(name = "customer_code", nullable = false, unique = true)
  private String customerCode;

  @Column(nullable = false)
  private String name;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false)
  private InvestorStatus status;

  @Builder
  private Investor(Long id, Long userId, String customerCode, String name, InvestorStatus status) {
    this.id = id;
    this.userId = userId;
    this.customerCode = customerCode;
    this.name = name;
    this.status = status;
  }
}
