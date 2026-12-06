package com.woncoin.broker.performancereview.service;

import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.broker.performancereview.dto.PerformanceReviews.Decided;
import com.woncoin.broker.performancereview.dto.PerformanceReviews.DecisionRequest;
import com.woncoin.broker.performancereview.dto.PerformanceReviews.Detail;
import com.woncoin.broker.performancereview.dto.PerformanceReviews.Page;
import com.woncoin.broker.performancereview.dto.PerformanceReviews.Status;
import com.woncoin.broker.performancereview.repository.PerformanceReviewRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class PerformanceReviewService {
  private final PerformanceReviewRepository reports;
  private final BrokerStaffAccess staff;
  private final BrokerIdempotencyService idempotency;
  private final Clock clock;

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Page list(String actor, Status status, int page, int size) {
    staff.requireActiveStaff(actor);
    if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    return new Page(reports.list(status, page, size), page, size, reports.count(status));
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Detail detail(String actor, UUID id) {
    staff.requireActiveStaff(actor);
    return reports.detail(id).orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
  }

  @Transactional
  public Decided decide(String actor, UUID id, String key, DecisionRequest request) {
    staff.lockActiveStaff(actor);
    return idempotency.execute(
        actor,
        "/api/v1/performance-reports/" + id + "/decisions",
        key,
        request,
        HttpStatus.ACCEPTED,
        Decided.class,
        () -> decideOnce(actor, id, request));
  }

  private Decided decideOnce(String actor, UUID id, DecisionRequest request) {
    Status current =
        reports.lock(id).orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    if (current != Status.SUBMITTED && current != Status.UNDER_REVIEW) {
      throw new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION);
    }
    Status status = Status.valueOf(request.decision().name());
    reports.decide(
        id,
        Long.parseLong(actor),
        status,
        status == Status.REJECTED ? request.reason() : null,
        clock.instant().truncatedTo(ChronoUnit.MICROS));
    return new Decided(id, status);
  }
}
