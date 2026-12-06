package com.woncoin.broker.company.service;

import com.woncoin.broker.company.dto.CompanyReviews.Accepted;
import com.woncoin.broker.company.dto.CompanyReviews.Decision;
import com.woncoin.broker.company.dto.CompanyReviews.DecisionEvent;
import com.woncoin.broker.company.dto.CompanyReviews.DecisionRequest;
import com.woncoin.broker.company.dto.CompanyReviews.Item;
import com.woncoin.broker.company.dto.CompanyReviews.Page;
import com.woncoin.broker.company.dto.CompanyReviews.RegistrationDetail;
import com.woncoin.broker.company.dto.CompanyReviews.Status;
import com.woncoin.broker.company.repository.CompanyDecisionRepository;
import com.woncoin.broker.global.client.IssuerCompanyClient;
import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.outbox.CompanyDecisionRelayConfig;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.integration.OutboxWriter;
import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CompanyReviewService {
  private final BrokerStaffAccess staff;
  private final IssuerCompanyClient issuer;
  private final CompanyDecisionRepository decisions;
  private final BrokerIdempotencyService idempotency;
  private final OutboxWriter outbox;
  private final Clock clock;

  public RegistrationDetail detail(String actor, UUID id) {
    staff.requireActiveStaff(actor);
    var company = issuer.get(id);
    if (!id.equals(company.companyId()))
      throw new BusinessException(CommonErrorCode.INTERNAL_ERROR);
    return new RegistrationDetail(
        id,
        company.name(),
        company.status(),
        company.updatedAt(),
        company.businessNumber(),
        company.documents() == null ? List.of() : company.documents(),
        decisions.history(id));
  }

  public Page list(String actor, Status status, int page, int size) {
    staff.requireActiveStaff(actor);
    if (page < 0 || size < 1 || size > 100) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    var result = issuer.list(status, page, size);
    return new Page(
        result.items().stream()
            .map(company ->
                new Item(
                    company.companyId(),
                    company.status(),
                    company.status() == Status.PENDING ? company.updatedAt() : null,
                    company.status() == Status.PENDING ? null : company.updatedAt(),
                    company.name()))
            .toList(),
        result.page(),
        result.size(),
        result.totalCount());
  }

  @Transactional
  public Accepted decide(String actor, String key, UUID companyId, DecisionRequest input) {
    staff.lockActiveStaff(actor);
    return idempotency.execute(
        actor,
        "/api/v1/companies/" + companyId + "/registration-decisions",
        key,
        input,
        HttpStatus.ACCEPTED,
        Accepted.class,
        () -> accept(actor, companyId, input));
  }

  private Accepted accept(String actor, UUID companyId, DecisionRequest input) {
    var current = issuer.get(companyId);
    if (current.status() != Status.PENDING || !input.requestedAt().equals(current.updatedAt())) {
      throw new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION);
    }
    var requestedAt =
        decisions
            .lockRegistrationRequest(companyId)
            .filter(input.requestedAt()::equals)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION));
    var event =
        new DecisionEvent(
            companyId,
            input.decision(),
            input.decision() == Decision.REJECTED ? input.reason() : null,
            clock.instant().truncatedTo(ChronoUnit.MICROS),
            requestedAt);
    if (!decisions.insert(actor, event)) {
      throw new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION);
    }
    outbox.append(CompanyDecisionRelayConfig.EVENT_TYPE, companyId.toString(), event);
    return new Accepted(companyId, event.decision(), event.decidedAt());
  }
}
