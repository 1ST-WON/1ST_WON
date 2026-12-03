package com.woncoin.issuer.project.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "projects", schema = "issuer")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Project {

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  private UUID id;

  @Column(name = "company_id", nullable = false)
  private UUID companyId;

  @Column(nullable = false)
  private String name;

  @Column(nullable = false)
  private String summary;

  @Column(name = "funding_purpose", nullable = false)
  private String fundingPurpose;

  @Column(name = "business_cost", nullable = false, precision = 19, scale = 0)
  private BigDecimal businessCost;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false)
  private ProjectStatus status;

  private Project(
      UUID companyId,
      String name,
      String summary,
      String fundingPurpose,
      BigDecimal businessCost,
      ProjectStatus status) {
    this.companyId = companyId;
    this.name = name;
    this.summary = summary;
    this.fundingPurpose = fundingPurpose;
    this.businessCost = businessCost;
    this.status = status;
  }

  public static Project draft(
      UUID companyId, String name, String summary, String fundingPurpose, BigDecimal businessCost) {
    return new Project(companyId, name, summary, fundingPurpose, businessCost, ProjectStatus.DRAFT);
  }
}
