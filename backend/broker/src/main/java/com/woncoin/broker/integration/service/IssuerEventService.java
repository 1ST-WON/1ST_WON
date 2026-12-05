package com.woncoin.broker.integration.service;

import com.woncoin.broker.company.repository.CompanyDecisionRepository;
import com.woncoin.broker.integration.dto.IssuerEvents.CompanyRegistration;
import com.woncoin.broker.integration.dto.IssuerEvents.Outcome;
import com.woncoin.broker.integration.dto.IssuerEvents.Request;
import com.woncoin.broker.integration.dto.IssuerEvents.Response;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications;
import com.woncoin.broker.issuanceapplication.repository.IssuanceApplicationRepository;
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
        var request = payload(event, IssuanceApplications.Submitted.class);
        if (!request.projectId().toString().equals(event.aggregateId())) {
          throw new BusinessException(CommonErrorCode.INVALID_INPUT);
        }
        yield () -> applications.receive(request, event.occurredAt());
      }
      default -> throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    };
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
