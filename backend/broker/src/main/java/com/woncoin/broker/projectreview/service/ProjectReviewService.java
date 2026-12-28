package com.woncoin.broker.projectreview.service;

import com.woncoin.broker.global.client.IssuerCompanyClient;
import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.outbox.CompanyDecisionRelayConfig;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.broker.projectreview.dto.ProjectReviews.DecisionLink;
import com.woncoin.broker.projectreview.dto.ProjectReviews.DecisionRequest;
import com.woncoin.broker.projectreview.dto.ProjectReviews.Page;
import com.woncoin.broker.projectreview.dto.ProjectReviews.ProjectInfo;
import com.woncoin.broker.projectreview.dto.ProjectReviews.Review;
import com.woncoin.broker.projectreview.dto.ProjectReviews.ReviewDetail;
import com.woncoin.broker.projectreview.dto.ProjectReviews.ReviewLinks;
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
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class ProjectReviewService {
  private final ProjectReviewRepository reviews;
  private final BrokerStaffAccess staff;
  private final IssuerCompanyClient issuer;
  private final BrokerIdempotencyService idempotency;
  private final OutboxWriter outbox;
  private final ObjectMapper mapper;
  private final Clock clock;

  public Page list(String actor, Status status, int page, int size, boolean includeProject) {
    staff.requireActiveStaff(actor);
    if (page < 0 || size < 1 || size > 100) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    long staffId = Long.parseLong(actor);
    var items = reviews.list(staffId, status, page, size);
    return new Page(
        items,
        page,
        size,
        reviews.count(staffId, status),
        includeProject
            ? issuer.getProjectNames(items.stream().map(Review::projectId).toList())
            : null);
  }

  @Transactional(propagation = Propagation.NOT_SUPPORTED)
  public byte[] documentPdf(String actor, UUID reviewId, UUID documentId) {
    staff.requireActiveStaff(actor);
    var review =
        reviews
            .find(reviewId)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND))
            .review();
    if (review.documentRefs().stream()
        .noneMatch(document ->
            documentId.equals(document.documentId()) && document.objectRef().endsWith(".pdf"))) {
      throw new BusinessException(CommonErrorCode.NOT_FOUND);
    }
    return issuer.getProjectDocumentPdf(review.projectId(), documentId);
  }

  public ReviewDetail detail(String actor, UUID reviewId, boolean includeProject) {
    staff.requireActiveStaff(actor);
    var state =
        reviews.find(reviewId).orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    var links =
        canDecide(state.review().status(), state.decisionPending())
            ? new ReviewLinks(
                new DecisionLink("POST", "/api/v1/project-reviews/" + reviewId + "/decisions"))
            : null;
    var project = includeProject ? issuer.getProject(state.review().projectId()) : null;
    return new ReviewDetail(
        state.review(),
        reviews.history(reviewId),
        project == null
            ? null
            : new ProjectInfo(
                project.name(),
                project.summary(),
                project.fundingPurpose(),
                project.businessCost()),
        links);
  }

  // 결정은 접수만 한다. Issuer에 반영되면 ReviewApplyingSender가 심사 상태를 바꾸므로, 그 전까지 응답과 조회는 RECEIVED다.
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
        HttpStatus.ACCEPTED,
        ReviewUpdate.class,
        () ->
            recordAction(
                actor,
                id,
                "REQUEST_SUPPLEMENT",
                Status.SUPPLEMENT_REQUIRED,
                input.reason(),
                mapper.writeValueAsString(input.missingDocumentTypes())));
  }

  @Transactional
  public ReviewUpdate decide(String actor, UUID id, String key, DecisionRequest input) {
    staff.lockActiveStaff(actor);
    return idempotency.execute(
        actor,
        "/api/v1/project-reviews/" + id + "/decisions",
        key,
        input,
        HttpStatus.ACCEPTED,
        ReviewUpdate.class,
        () ->
            switch (input.decision()) {
              case APPROVED ->
                  recordAction(actor, id, "APPROVE", Status.APPROVED, input.reason(), null);
              case REJECTED ->
                  recordAction(actor, id, "REJECT", Status.REJECTED, input.reason(), null);
            });
  }

  private ReviewUpdate recordAction(
      String actor, UUID id, String action, Status next, String reason, String missingTypes) {
    var locked =
        reviews.lock(id).orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    if (!canDecide(locked.status(), locked.decisionPending())) {
      throw new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION);
    }
    var now = clock.instant().truncatedTo(ChronoUnit.MICROS);
    var change =
        reviews.recordAction(id, Long.parseLong(actor), action, next, reason, missingTypes, now);
    outbox.append(
        CompanyDecisionRelayConfig.PROJECT_REVIEW_STATUS_CHANGED,
        change.projectId().toString(),
        new StatusChanged(id, change.projectId(), change.sequence(), next, reason, now));
    return new ReviewUpdate(id, locked.status(), now);
  }

  private static boolean canDecide(Status status, boolean decisionPending) {
    return status == Status.RECEIVED && !decisionPending;
  }
}
