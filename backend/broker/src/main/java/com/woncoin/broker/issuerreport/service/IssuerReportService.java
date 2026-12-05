package com.woncoin.broker.issuerreport.service;

import com.woncoin.broker.issuerreport.dto.IssuerReports.*;
import com.woncoin.broker.issuerreport.dto.ReportPageCondition;
import com.woncoin.broker.issuerreport.repository.IssuerReportRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import jakarta.validation.Validator;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class IssuerReportService {
  private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

  private final IssuerReportRepository repository;
  private final Clock clock;
  private final Validator validator;

  public UUID offeringProject(UUID id) {
    return project(repository.offeringProject(id));
  }

  public UUID securityProject(UUID id) {
    return project(repository.securityProject(id));
  }

  public UUID contractProject(UUID id) {
    return project(repository.contractProject(id));
  }

  public UUID roundProject(UUID id) {
    return project(repository.roundProject(id));
  }

  public Round round(UUID id, UUID projectId) {
    check(roundProject(id), projectId);
    return repository.round(id);
  }

  public Contract contract(UUID id, UUID projectId) {
    check(id, projectId);
    return repository
        .currentContract(id)
        .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
  }

  // 끝난 날(오늘 한국 날짜 전)까지만 공모 시작일부터 하루 단위로 나눈다. 칸 경계와 누적값이 조회 범위와 무관해야
  // 범위를 바꿔 여러 번 조회해도 차이로 한 사람의 청약이 드러나지 않는다.
  public SubscriptionTrend subscriptionTrend(UUID id, UUID projectId) {
    check(offeringProject(id), projectId);
    Optional<Instant> opensAt = repository.opensAt(id);
    if (opensAt.isEmpty()) {
      return new SubscriptionTrend(null, List.of());
    }
    LocalDate firstDay = LocalDate.ofInstant(opensAt.get(), SEOUL);
    LocalDate today = LocalDate.now(clock.withZone(SEOUL));
    var rows = repository.investorDays(id, today.atStartOfDay(SEOUL).toInstant());
    return new SubscriptionTrend(
        opensAt.get(), SubscriptionTrendBuckets.cumulate(firstDay, today, rows));
  }

  public PerformanceReports performanceReports(UUID id, UUID projectId, ReportPageCondition page) {
    check(id, projectId);
    requireValidPage(page);
    return repository.performanceReports(id, page.pageNumber(), page.pageSize());
  }

  public Reviews reviews(UUID id, UUID projectId, ReportPageCondition page) {
    check(id, projectId);
    requireValidPage(page);
    return repository.reviews(id, page.pageNumber(), page.pageSize());
  }

  public Valuations valuations(UUID id, UUID projectId, ReportPageCondition page) {
    check(id, projectId);
    requireValidPage(page);
    return repository.valuations(id, page.pageNumber(), page.pageSize());
  }

  public Offering offering(UUID id, UUID projectId) {
    check(offeringProject(id), projectId);
    return repository.offering(id);
  }

  public Distributions distributions(UUID id, UUID projectId, ReportPageCondition page) {
    check(securityProject(id), projectId);
    requireValidPage(page);
    return repository.distributions(id, page.pageNumber(), page.pageSize());
  }

  public Allocation allocation(UUID id, UUID projectId) {
    check(offeringProject(id), projectId);
    return repository.allocation(id);
  }

  public Issuance issuance(UUID id, UUID projectId) {
    check(securityProject(id), projectId);
    return repository.issuance(id);
  }

  public Funding funding(UUID id, UUID projectId) {
    check(securityProject(id), projectId);
    return repository.funding(id);
  }

  public Rights rights(UUID id, UUID projectId, Instant asOf) {
    check(securityProject(id), projectId);
    return repository.rights(id, asOf == null ? clock.instant() : asOf);
  }

  public Events events(
      UUID id, UUID projectId, Instant from, Instant to, EventType type, int page, int size) {
    check(securityProject(id), projectId);
    period(from, to);
    page(page, size);
    return repository.events(id, from, to, type, page, size);
  }

  public Trading trading(UUID id, UUID projectId, Instant from, Instant to, EventType type) {
    check(securityProject(id), projectId);
    period(from, to);
    if (type != null && type != EventType.TRANSFER) return new Trading(0, "0", "0");
    return repository.trading(id, from, to);
  }

  public Closeout closeout(UUID id, UUID projectId) {
    check(securityProject(id), projectId);
    return repository.closeout(id);
  }

  private static UUID project(Optional<UUID> project) {
    return project.orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
  }

  private static void check(UUID actual, UUID requested) {
    if (!actual.equals(requested)) throw new BusinessException(CommonErrorCode.NOT_FOUND);
  }

  private void requireValidPage(ReportPageCondition page) {
    if (!validator.validate(page).isEmpty()) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
  }

  private static void page(int page, int size) {
    if (page < 0 || size < 1 || size > 100)
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
  }

  private static void period(Instant from, Instant to) {
    if (from != null && to != null && !from.isBefore(to))
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
  }
}
