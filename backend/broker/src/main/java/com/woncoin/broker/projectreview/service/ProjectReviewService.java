package com.woncoin.broker.projectreview.service;

import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.outbox.CompanyDecisionRelayConfig;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.broker.projectreview.dto.ProjectReviews.Page;
import com.woncoin.broker.projectreview.dto.ProjectReviews.Review;
import com.woncoin.broker.projectreview.dto.ProjectReviews.ReviewUpdate;
import com.woncoin.broker.projectreview.dto.ProjectReviews.Status;
import com.woncoin.broker.projectreview.dto.ProjectReviews.StatusChanged;
import com.woncoin.broker.projectreview.dto.ProjectReviews.SupplementRequest;
import com.woncoin.broker.projectreview.repository.ProjectReviewRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.integration.OutboxWriter;
import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class ProjectReviewService {
  private final ProjectReviewRepository reviews;
  private final BrokerStaffAccess staff;
  private final BrokerIdempotencyService idempotency;
  private final OutboxWriter outbox;
  private final ObjectMapper mapper;
  private final Clock clock;

  public Page list(String actor, Status status, int page, int size) {
    staff.requireActiveStaff(actor);
    if (page < 0 || size < 1 || size > 100) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    return new Page(reviews.list(status, page, size), page, size, reviews.count(status));
  }

  public Review detail(String actor, UUID reviewId) {
    staff.requireActiveStaff(actor);
    return reviews
        .find(reviewId)
        .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
  }

  @Transactional
  public ReviewUpdate requestSupplement(
      String actor, UUID id, String key, SupplementRequest input) {
    staff.lockActiveStaff(actor);
    if (input.missingDocumentTypes().stream().distinct().count()
        != input.missingDocumentTypes().size()) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    return idempotency.execute(
        actor,
        "/api/v1/project-reviews/" + id + "/supplement-requests",
        key,
        input,
        HttpStatus.CREATED,
        ReviewUpdate.class,
        () -> supplement(actor, id, input));
  }

  private ReviewUpdate supplement(String actor, UUID id, SupplementRequest input) {
    var status =
        reviews.lockStatus(id).orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    if (status != Status.RECEIVED) {
      throw new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION);
    }
    var now = clock.instant().truncatedTo(ChronoUnit.MICROS);
    var change =
        reviews.requestSupplement(
            id,
            Long.parseLong(actor),
            input.reason(),
            mapper.writeValueAsString(input.missingDocumentTypes()),
            now);
    outbox.append(
        CompanyDecisionRelayConfig.PROJECT_REVIEW_STATUS_CHANGED,
        change.projectId().toString(),
        new StatusChanged(
            id,
            change.projectId(),
            change.sequence(),
            Status.SUPPLEMENT_REQUIRED,
            input.reason(),
            now));
    return new ReviewUpdate(id, Status.SUPPLEMENT_REQUIRED, now);
  }
}
