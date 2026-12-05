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
import java.time.Instant;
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

  @Column(name = "current_review_id")
  private UUID currentReviewId;

  @Column(name = "current_review_sequence", nullable = false)
  private long currentReviewSequence;

  @Column(name = "issuance_application_id")
  private UUID issuanceApplicationId;

  @Column(name = "offering_id")
  private UUID offeringId;

  @Column(name = "security_id")
  private UUID securityId;

  // 등록 시각은 DB 기본값(now())으로만 채운다.
  @Column(name = "created_at", insertable = false, updatable = false)
  private Instant createdAt;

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

  // 반려된 사업도 새 심사 ID로 다시 심사를 요청할 수 있다.
  public boolean canRequestReview() {
    return status == ProjectStatus.DRAFT || status == ProjectStatus.REJECTED;
  }

  public void requestReview(UUID reviewId) {
    this.status = ProjectStatus.SUBMITTED;
    this.currentReviewId = reviewId;
    this.currentReviewSequence = 0;
  }

  public boolean awaitsSupplementFor(UUID reviewId) {
    return status == ProjectStatus.SUPPLEMENT_REQUIRED && reviewId.equals(currentReviewId);
  }

  public void submitSupplement() {
    this.status = ProjectStatus.SUBMITTED;
  }

  // Broker 심사 결과는 지금 심사에 대한 것이고, 마지막으로 반영한 순번보다 뒤이며, 허용된 전이일 때만 반영한다.
  // 보완 제출로 SUBMITTED가 된 뒤 늦게 온 보완 요청처럼 전이 표만으로는 못 거르는 옛 통보를 순번으로 거른다.
  public boolean applyReviewStatus(UUID reviewId, long sequence, ProjectStatus next) {
    if (!reviewId.equals(currentReviewId)
        || sequence <= currentReviewSequence
        || !ReviewTransitions.allows(status, next)) {
      return false;
    }
    this.status = next;
    this.currentReviewSequence = sequence;
    return true;
  }

  // 발행 신청은 사업마다 한 번이고, 지금 심사로 승인된 사업만 받는다.
  public boolean canApplyForIssuance(UUID reviewId) {
    return status == ProjectStatus.APPROVED
        && reviewId.equals(currentReviewId)
        && issuanceApplicationId == null;
  }

  public void applyForIssuance(UUID applicationId) {
    this.issuanceApplicationId = applicationId;
  }

  // 지금 신청에 대한 결과만 반영한다. 반려면 신청 ID를 비워 새 신청 ID로 다시 신청할 수 있게 한다.
  public boolean decideIssuance(UUID applicationId, boolean rejected) {
    if (!applicationId.equals(issuanceApplicationId)) {
      return false;
    }
    if (rejected) {
      this.issuanceApplicationId = null;
    }
    return true;
  }

  public boolean hasIssuedSecurity() {
    return securityId != null;
  }

  // Broker 연결 통보는 처음 값만 저장한다. 같은 값이 다시 오면 반영된 것으로 보고, 다른 값은 바꾸지 않는다.
  public boolean linkOffering(UUID offeringId) {
    if (this.offeringId == null) {
      this.offeringId = offeringId;
    }
    return this.offeringId.equals(offeringId);
  }

  public boolean linkSecurity(UUID securityId) {
    if (this.securityId == null) {
      this.securityId = securityId;
    }
    return this.securityId.equals(securityId);
  }
}
