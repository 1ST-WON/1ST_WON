package com.woncoin.issuer.integration.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.integration.InboxRecorder;
import com.woncoin.issuer.company.entity.CompanyStatus;
import com.woncoin.issuer.company.service.CompanyService;
import com.woncoin.issuer.global.outbox.IssuerEventTypes;
import com.woncoin.issuer.integration.dto.BrokerEventRequest;
import com.woncoin.issuer.integration.dto.BrokerEventResponse;
import com.woncoin.issuer.integration.dto.BrokerEventResponse.Outcome;
import com.woncoin.issuer.integration.dto.CompanyRegistrationDecided;
import com.woncoin.issuer.integration.dto.IssuanceApplicationDecided;
import com.woncoin.issuer.integration.dto.ProjectOfferingLinked;
import com.woncoin.issuer.integration.dto.ProjectReviewStatusChanged;
import com.woncoin.issuer.integration.dto.ProjectSecurityIssued;
import com.woncoin.issuer.issuance.service.IssuanceApplicationService;
import com.woncoin.issuer.project.entity.ProjectStatus;
import com.woncoin.issuer.project.service.ProjectLinkService;
import com.woncoin.issuer.project.service.ProjectReviewService;
import jakarta.validation.Validator;
import java.util.function.BooleanSupplier;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

// 형식 검사를 inbox 기록보다 먼저 한다. 형식이 틀린 편지는 기록 없이 400이라 Broker가 고쳐 다시 보낼 수 있다.
// inbox 기록과 업무 반영은 한 트랜잭션이다. 반영 중 DB 오류면 기록도 롤백되어 Broker 재시도 때 다시 처리된다.
@Slf4j
@Service
@RequiredArgsConstructor
public class BrokerEventService {

  private static final String SOURCE = "broker";

  private final InboxRecorder inboxRecorder;
  private final CompanyService companyService;
  private final ProjectReviewService projectReviewService;
  private final ProjectLinkService projectLinkService;
  private final IssuanceApplicationService issuanceApplicationService;
  private final ObjectMapper objectMapper;
  private final Validator validator;

  @Transactional
  public BrokerEventResponse receive(BrokerEventRequest event) {
    BooleanSupplier apply = handlerFor(event);
    if (!inboxRecorder.recordFirst(SOURCE, event.eventId())) {
      return new BrokerEventResponse(event.eventId().toString(), Outcome.DUPLICATE);
    }
    if (!apply.getAsBoolean()) {
      log.warn(
          "현재 상태와 맞지 않아 Broker 편지를 반영하지 않았다: eventId={}, eventType={}, aggregateId={}",
          event.eventId(),
          event.eventType(),
          event.aggregateId());
      return new BrokerEventResponse(event.eventId().toString(), Outcome.IGNORED);
    }
    return new BrokerEventResponse(event.eventId().toString(), Outcome.APPLIED);
  }

  private BooleanSupplier handlerFor(BrokerEventRequest event) {
    return switch (event.eventType()) {
      case IssuerEventTypes.COMPANY_REGISTRATION_DECIDED -> {
        CompanyRegistrationDecided decided = payload(event, CompanyRegistrationDecided.class);
        requireAggregate(event, decided.companyId().toString());
        yield () ->
            companyService.applyRegistrationDecision(
                decided.companyId(),
                CompanyStatus.valueOf(decided.decision().name()),
                decided.reason(),
                decided.requestedAt());
      }
      case IssuerEventTypes.PROJECT_REVIEW_STATUS_CHANGED -> {
        ProjectReviewStatusChanged changed = payload(event, ProjectReviewStatusChanged.class);
        requireAggregate(event, changed.projectId().toString());
        yield () ->
            projectReviewService.applyReviewStatus(
                changed.projectId(),
                changed.reviewId(),
                changed.sequence(),
                ProjectStatus.valueOf(changed.status().name()));
      }
      case IssuerEventTypes.PROJECT_OFFERING_LINKED -> {
        ProjectOfferingLinked linked = payload(event, ProjectOfferingLinked.class);
        requireAggregate(event, linked.projectId().toString());
        yield () -> projectLinkService.linkOffering(linked.projectId(), linked.offeringId());
      }
      case IssuerEventTypes.PROJECT_SECURITY_ISSUED -> {
        ProjectSecurityIssued issued = payload(event, ProjectSecurityIssued.class);
        requireAggregate(event, issued.projectId().toString());
        yield () -> projectLinkService.linkSecurity(issued.projectId(), issued.securityId());
      }
      case IssuerEventTypes.ISSUANCE_APPLICATION_DECIDED -> {
        IssuanceApplicationDecided decided = payload(event, IssuanceApplicationDecided.class);
        requireAggregate(event, decided.projectId().toString());
        yield () ->
            issuanceApplicationService.applyDecision(
                decided.projectId(),
                decided.applicationId(),
                decided.decision() == IssuanceApplicationDecided.Decision.REJECTED);
      }
      default -> throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    };
  }

  private <T> T payload(BrokerEventRequest event, Class<T> type) {
    if (!event.payload().isObject()) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    T payload;
    try {
      payload = objectMapper.treeToValue(event.payload(), type);
    } catch (JacksonException e) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT, e);
    }
    if (payload == null || !validator.validate(payload).isEmpty()) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    return payload;
  }

  private static void requireAggregate(BrokerEventRequest event, String expected) {
    if (!expected.equals(event.aggregateId())) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
  }
}
