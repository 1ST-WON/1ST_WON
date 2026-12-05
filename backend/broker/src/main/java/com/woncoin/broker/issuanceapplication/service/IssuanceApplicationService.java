package com.woncoin.broker.issuanceapplication.service;

import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.outbox.CompanyDecisionRelayConfig;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.ContractRequest;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.ContractResult;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.DecidedEvent;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.DecisionRequest;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.Item;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.Page;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.Status;
import com.woncoin.broker.issuanceapplication.repository.IssuanceApplicationRepository;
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

@Service
@RequiredArgsConstructor
public class IssuanceApplicationService {
  private final IssuanceApplicationRepository applications;
  private final BrokerStaffAccess staff;
  private final BrokerIdempotencyService idempotency;
  private final OutboxWriter outbox;
  private final Clock clock;

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Page list(String actor, Status status, int page, int size) {
    staff.requireActiveStaff(actor);
    if (page < 0 || size < 1 || size > 100) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    return new Page(applications.list(status, page, size), page, size, applications.count(status));
  }

  @Transactional
  public Item decide(String actor, UUID id, String key, DecisionRequest input) {
    staff.lockActiveStaff(actor);
    return idempotency.execute(
        actor,
        "/api/v1/issuance-applications/" + id + "/decisions",
        key,
        input,
        HttpStatus.OK,
        Item.class,
        () -> decideOnce(actor, id, input));
  }

  @Transactional
  public ContractResult registerContract(String actor, UUID id, String key, ContractRequest input) {
    staff.lockActiveStaff(actor);
    return idempotency.execute(
        actor,
        "/api/v1/issuance-applications/" + id + "/contracts",
        key,
        input,
        HttpStatus.CREATED,
        ContractResult.class,
        () -> registerContractOnce(id, input));
  }

  private ContractResult registerContractOnce(UUID id, ContractRequest input) {
    var application =
        applications.lock(id).orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    if (application.status() != Status.APPROVED
        || applications
            .latestContract(id)
            .filter(contract ->
                "ACCEPTED".equals(contract.status()) || input.termsVersion() <= contract.version())
            .isPresent()) {
      throw new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION);
    }
    return applications.registerContract(id, input);
  }

  private Item decideOnce(String actor, UUID id, DecisionRequest input) {
    var application =
        applications.lock(id).orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    if (application.status() != Status.SUBMITTED && application.status() != Status.UNDER_REVIEW) {
      throw new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION);
    }
    var event =
        new DecidedEvent(
            id,
            application.projectId(),
            input.decision(),
            input.reason(),
            clock.instant().truncatedTo(ChronoUnit.MICROS));
    applications.decide(event, Long.parseLong(actor));
    outbox.append(
        CompanyDecisionRelayConfig.ISSUANCE_APPLICATION_DECIDED,
        application.projectId().toString(),
        event);
    return new Item(id, application.projectId(), Status.valueOf(input.decision().name()));
  }
}
