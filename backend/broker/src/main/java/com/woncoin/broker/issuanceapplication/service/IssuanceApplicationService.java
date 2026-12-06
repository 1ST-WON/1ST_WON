package com.woncoin.broker.issuanceapplication.service;

import com.woncoin.broker.global.client.IssuerCompanyClient;
import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.outbox.CompanyDecisionRelayConfig;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.ContractRequest;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.ContractResult;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.DecidedEvent;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.DecisionRequest;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.Detail;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.DetailView;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.Item;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.Page;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.ProjectSummary;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.Status;
import com.woncoin.broker.issuanceapplication.repository.IssuanceApplicationRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.integration.OutboxWriter;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class IssuanceApplicationService {
  private final IssuanceApplicationRepository applications;
  private final BrokerStaffAccess staff;
  private final BrokerIdempotencyService idempotency;
  private final OutboxWriter outbox;
  private final Clock clock;
  private final IssuerCompanyClient issuer;

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Page list(String actor, Status status, int page, int size, boolean includeProject) {
    staff.requireActiveStaff(actor);
    if (page < 0 || size < 1 || size > 100) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    var items = applications.list(status, page, size);
    return new Page(
        items,
        page,
        size,
        applications.count(status),
        includeProject
            ? issuer.getProjectNames(items.stream().map(item -> item.projectId()).toList())
            : null);
  }

  public DetailView detail(String actor, UUID id, boolean includeProject) {
    staff.requireActiveStaff(actor);
    Detail detail =
        applications
            .findDetail(id)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    if (!includeProject) return new DetailView(detail, null);
    var project = issuer.getProject(detail.projectId());
    var company = issuer.get(project.companyId());
    if (!project.companyId().equals(company.companyId())) {
      throw new BusinessException(CommonErrorCode.INTERNAL_ERROR);
    }
    return new DetailView(
        detail,
        new ProjectSummary(
            project.companyId(),
            company.name(),
            project.name(),
            project.summary(),
            project.fundingPurpose(),
            project.businessCost()));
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
    if (!applications.hasDocument(id, input.contractDocumentId())) {
      throw new BusinessException(CommonErrorCode.NOT_FOUND);
    }
    return applications.registerContract(id, input);
  }

  @Transactional(propagation = Propagation.MANDATORY)
  public boolean accept(UUID projectId, UUID contractId, int version, long actor, Instant at) {
    if (currentProposal(projectId, contractId, version).isEmpty()) {
      return false;
    }
    applications.acceptContract(contractId, actor, at);
    return true;
  }

  @Transactional(propagation = Propagation.MANDATORY)
  public boolean reject(
      UUID projectId, UUID contractId, int version, long actor, Instant at, String reason) {
    var application = currentProposal(projectId, contractId, version);
    if (application.isEmpty()) {
      return false;
    }
    UUID applicationId = application.get().applicationId();
    applications.rejectContract(contractId, actor, at, reason);
    applications.cancel(applicationId);
    outbox.append(
        CompanyDecisionRelayConfig.ISSUANCE_APPLICATION_DECIDED,
        projectId.toString(),
        new DecidedEvent(applicationId, projectId, Status.CANCELLED, "CONTRACT_REJECTED", at));
    return true;
  }

  private Optional<Item> currentProposal(UUID projectId, UUID contractId, int version) {
    return applications
        .lockCurrent(projectId)
        .filter(application -> application.status() == Status.APPROVED)
        .filter(application ->
            applications
                .latestContract(application.applicationId())
                .filter(contract ->
                    contract.contractId().equals(contractId)
                        && contract.version() == version
                        && "PROPOSED".equals(contract.status()))
                .isPresent());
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
            Status.valueOf(input.decision().name()),
            input.reason(),
            clock.instant().truncatedTo(ChronoUnit.MICROS));
    applications.decide(event, Long.parseLong(actor));
    outbox.append(
        CompanyDecisionRelayConfig.ISSUANCE_APPLICATION_DECIDED,
        application.projectId().toString(),
        event);
    return new Item(id, application.projectId(), event.decision());
  }
}
