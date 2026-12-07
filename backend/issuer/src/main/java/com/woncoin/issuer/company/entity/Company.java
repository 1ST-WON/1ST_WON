package com.woncoin.issuer.company.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "companies", schema = "issuer")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class Company {

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  private UUID id;

  @Column(name = "business_number", nullable = false, unique = true)
  private String businessNumber;

  @Column(nullable = false)
  private String name;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false)
  private CompanyStatus status;

  @Column(name = "review_reason")
  private String reviewReason;

  @Column(name = "status_changed_at", nullable = false)
  private Instant statusChangedAt;

  @Column(name = "representative_name")
  private String representativeName;

  @Column(name = "manager_name")
  private String managerName;

  @Column(name = "manager_phone")
  private String managerPhone;

  @Column(name = "registration_requested_at")
  private Instant registrationRequestedAt;

  private Company(
      String businessNumber,
      String name,
      String representativeName,
      String managerName,
      String managerPhone,
      CompanyStatus status,
      Instant statusChangedAt) {
    this.businessNumber = businessNumber;
    this.name = name;
    this.representativeName = representativeName;
    this.managerName = managerName;
    this.managerPhone = managerPhone;
    this.status = status;
    this.statusChangedAt = statusChangedAt;
    this.registrationRequestedAt = statusChangedAt;
  }

  public static Company pending(
      String businessNumber,
      String name,
      String representativeName,
      String managerName,
      String managerPhone,
      Instant now) {
    return new Company(
        businessNumber,
        name,
        representativeName,
        managerName,
        managerPhone,
        CompanyStatus.PENDING,
        now);
  }

  public boolean isRejected() {
    return status == CompanyStatus.REJECTED;
  }

  // 승인 요청을 보낼 때의 상태 변경 시각을 Broker가 결과에 되돌려 준다. 재신청으로 시각이 바뀌었으면 옛 요청의 결과다.
  public boolean awaitsDecisionOn(Instant requestedAt) {
    return status == CompanyStatus.PENDING && statusChangedAt.equals(requestedAt);
  }

  // 잠근 행에서만 부른다. 변경 시각은 GREATEST(지금, 이전 값 + 1마이크로초)다.
  public void requestRegistrationAgain(Instant now) {
    this.status = CompanyStatus.PENDING;
    this.reviewReason = null;
    this.statusChangedAt = advance(now);
    this.registrationRequestedAt = statusChangedAt;
  }

  // 잠근 행에서만 부른다. 변경 시각은 GREATEST(지금, 이전 값 + 1마이크로초)다.
  public void decide(CompanyStatus decision, String reason, Instant now) {
    this.status = decision;
    this.reviewReason = decision == CompanyStatus.REJECTED ? reason : null;
    this.statusChangedAt = advance(now);
  }

  // 시계가 멈추거나 뒤로 가도 변경 시각이 늘어나야, 재신청 전 요청의 결과(옛 requestedAt)가 새 요청 시각과 우연히 같아지지 않는다.
  private Instant advance(Instant now) {
    Instant next = statusChangedAt.plus(1, ChronoUnit.MICROS);
    return now.isAfter(next) ? now : next;
  }
}
