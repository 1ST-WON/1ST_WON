package com.woncoin.broker.integration.service;

import com.woncoin.broker.company.repository.CompanyDecisionRepository;
import com.woncoin.broker.distribution.dto.DistributionPayments.Requested;
import com.woncoin.broker.distribution.service.DistributionPaymentService;
import com.woncoin.broker.integration.dto.IssuerEvents.CompanyRegistration;
import com.woncoin.broker.integration.dto.IssuerEvents.Outcome;
import com.woncoin.broker.integration.dto.IssuerEvents.Request;
import com.woncoin.broker.integration.dto.IssuerEvents.Response;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications;
import com.woncoin.broker.issuanceapplication.repository.IssuanceApplicationRepository;
import com.woncoin.broker.issuanceapplication.service.IssuanceApplicationService;
import com.woncoin.broker.performancereview.dto.PerformanceReviews;
import com.woncoin.broker.performancereview.repository.PerformanceReviewRepository;
import com.woncoin.broker.projectreview.dto.ProjectReviews.Document;
import com.woncoin.broker.projectreview.dto.ProjectReviews.Submitted;
import com.woncoin.broker.projectreview.repository.ProjectReviewRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.integration.InboxRecorder;
import jakarta.validation.Validator;
import java.time.temporal.ChronoUnit;
import java.util.function.BooleanSupplier;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

@Slf4j
@Service
@RequiredArgsConstructor
public class IssuerEventService {
  private final InboxRecorder inbox;
  private final CompanyDecisionRepository decisions;
  private final ProjectReviewRepository reviews;
  private final IssuanceApplicationRepository applications;
  private final IssuanceApplicationService issuance;
  private final PerformanceReviewRepository performanceReviews;
  private final DistributionPaymentService distributionPayments;
  private final Validator validator;
  private final ObjectMapper mapper;

  @Transactional
  public Response receive(Request event) {
    var apply = handler(event);
    if (!inbox.recordFirst("issuer", event.eventId())) {
      return new Response(event.eventId(), Outcome.DUPLICATE);
    }
    if (!apply.getAsBoolean()) {
      log.warn(
          "이미 처리된 업무 요청을 반영하지 않았다: eventId={}, eventType={}", event.eventId(), event.eventType());
      return new Response(event.eventId(), Outcome.IGNORED);
    }
    return new Response(event.eventId(), Outcome.APPLIED);
  }

  private BooleanSupplier handler(Request event) {
    return switch (event.eventType()) {
      case "COMPANY_REGISTRATION_REQUESTED" -> {
        var request = payload(event, CompanyRegistration.class);
        if (!request.companyId().toString().equals(event.aggregateId())
            || !request
                .requestedAt()
                .equals(request.requestedAt().truncatedTo(ChronoUnit.MICROS))) {
          throw new BusinessException(CommonErrorCode.INVALID_INPUT);
        }
        yield () -> decisions.recordRegistration(request.companyId(), request.requestedAt());
      }
      case "PROJECT_REVIEW_REQUESTED", "PROJECT_REVIEW_SUPPLEMENTED" -> {
        var request = payload(event, Submitted.class);
        if (!request.projectId().toString().equals(event.aggregateId())
            || request.documents().stream().map(Document::documentId).distinct().count()
                != request.documents().size()) {
          throw new BusinessException(CommonErrorCode.INVALID_INPUT);
        }
        if ("PROJECT_REVIEW_REQUESTED".equals(event.eventType())) {
          yield () -> reviews.insert(request, event.occurredAt());
        }
        yield () -> reviews.resubmit(request, event.occurredAt());
      }
      case "ISSUANCE_APPLICATION_SUBMITTED" -> {
        if (!event.payload().path("desiredQuantity").isString()
            || !event.payload().path("desiredUnitPrice").isString()) {
          throw new BusinessException(CommonErrorCode.INVALID_INPUT);
        }
        validateIssuancePreferences(event);
        var request = payload(event, IssuanceApplications.Submitted.class);
        if (!request.projectId().toString().equals(event.aggregateId())) {
          throw new BusinessException(CommonErrorCode.INVALID_INPUT);
        }
        yield () -> applications.receive(request, event.occurredAt());
      }
      case "CONTRACT_ACCEPTED" -> {
        validateContractFields(event, "acceptedBy", "acceptedAt");
        var request = payload(event, IssuanceApplications.ContractAccepted.class);
        long actor = contractActor(event, request.projectId().toString(), request.acceptedBy());
        yield () ->
            issuance.accept(
                request.projectId(),
                request.contractId(),
                request.version(),
                actor,
                request.acceptedAt());
      }
      case "CONTRACT_REJECTED" -> {
        validateContractFields(event, "rejectedBy", "rejectedAt");
        var request = payload(event, IssuanceApplications.ContractRejected.class);
        long actor = contractActor(event, request.projectId().toString(), request.rejectedBy());
        yield () ->
            issuance.reject(
                request.projectId(),
                request.contractId(),
                request.version(),
                actor,
                request.rejectedAt(),
                request.reason());
      }
      case "PERFORMANCE_REPORT_SUBMITTED" -> {
        var request = payload(event, PerformanceReviews.Submitted.class);
        if (!request.projectId().toString().equals(event.aggregateId())
            || request.documents().stream().map(Document::documentId).distinct().count()
                != request.documents().size()) {
          throw new BusinessException(CommonErrorCode.INVALID_INPUT);
        }
        yield () -> performanceReviews.receive(request);
      }
      case "PAYOUT_REQUESTED" -> {
        var version = event.payload().path("expectedVersion");
        if (!version.isIntegralNumber() || !version.canConvertToLong()) {
          throw new BusinessException(CommonErrorCode.INVALID_INPUT);
        }
        var request = payload(event, Requested.class);
        if (!request.projectId().toString().equals(event.aggregateId())) {
          throw new BusinessException(CommonErrorCode.INVALID_INPUT);
        }
        yield () -> distributionPayments.receive(request);
      }
      default -> throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    };
  }

  private void validateIssuancePreferences(Request event) {
    var body = event.payload();
    if (!body.has("desiredOpensAt")
        && !body.has("desiredClosesAt")
        && !body.has("desiredMinSuccessRateBps")
        && !body.has("applicationReason")) {
      return;
    }
    var opensAt = body.path("desiredOpensAt");
    var closesAt = body.path("desiredClosesAt");
    var ratio = body.path("desiredMinSuccessRateBps");
    if (!opensAt.isString()
        || !opensAt.asString().endsWith("Z")
        || !closesAt.isString()
        || !closesAt.asString().endsWith("Z")
        || !ratio.isIntegralNumber()
        || !ratio.canConvertToInt()
        || !body.path("applicationReason").isString()) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
  }

  private void validateContractFields(Request event, String actor, String timestamp) {
    var body = event.payload();
    if (!body.path("version").isIntegralNumber()
        || !body.path("version").canConvertToInt()
        || !body.path(actor).isString()
        || !body.path(timestamp).isString()
        || !body.path(timestamp).asString().endsWith("Z")
        || (body.hasNonNull("reason") && !body.path("reason").isString())) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
  }

  private long contractActor(Request event, String projectId, String actor) {
    if (!projectId.equals(event.aggregateId())) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    try {
      return Long.parseLong(actor);
    } catch (NumberFormatException e) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT, e);
    }
  }

  private <T> T payload(Request event, Class<T> type) {
    if (!event.payload().isObject()) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    T request;
    try {
      request = mapper.treeToValue(event.payload(), type);
    } catch (JacksonException e) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT, e);
    }
    if (request == null || !validator.validate(request).isEmpty()) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    return request;
  }
}
