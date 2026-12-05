package com.woncoin.issuer.issuance.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.idempotency.IdempotencyService;
import com.woncoin.common.integration.OutboxWriter;
import com.woncoin.issuer.global.outbox.IssuerEventTypes;
import com.woncoin.issuer.issuance.dto.IssuanceApplicationEvent;
import com.woncoin.issuer.issuance.dto.IssuanceApplicationRequest;
import com.woncoin.issuer.issuance.dto.IssuanceApplicationResponse;
import com.woncoin.issuer.project.entity.Project;
import com.woncoin.issuer.project.repository.ProjectRepository;
import com.woncoin.issuer.project.service.ProjectMembershipService;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

// 발행 신청 ID는 Issuer가 만들고 사업에 남긴다. Broker 쪽 신청 행은 편지를 받은 Broker가 같은 ID로 만든다(ADR-93).
@Service
@RequiredArgsConstructor
public class IssuanceApplicationService {

  private static final String ROUTE = "/api/v1/projects/{id}/issuance-applications";
  private static final String SUBMITTED = "SUBMITTED";

  private final ProjectMembershipService membership;
  private final ProjectRepository projectRepository;
  private final IdempotencyService idempotencyService;
  private final OutboxWriter outboxWriter;

  @Transactional
  public IssuanceApplicationResponse apply(
      long userId, String key, UUID projectId, IssuanceApplicationRequest request) {
    UUID companyId = membership.lockMemberProject(userId, projectId);
    return idempotencyService.execute(
        String.valueOf(userId),
        ROUTE,
        key,
        Map.of("projectId", projectId, "request", request),
        HttpStatus.CREATED,
        IssuanceApplicationResponse.class,
        () -> submit(projectId, companyId, request));
  }

  @Transactional(propagation = Propagation.MANDATORY)
  public boolean applyDecision(UUID projectId, UUID applicationId, boolean rejected) {
    Optional<Project> found = projectRepository.findByIdForUpdate(projectId);
    if (found.isEmpty() || !found.get().decideIssuance(applicationId, rejected)) {
      return false;
    }
    projectRepository.flush();
    return true;
  }

  private IssuanceApplicationResponse submit(
      UUID projectId, UUID companyId, IssuanceApplicationRequest request) {
    Project project = membership.lockProject(projectId);
    if (!project.canApplyForIssuance(request.reviewId())) {
      throw new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION);
    }
    UUID applicationId = UUID.randomUUID();
    project.applyForIssuance(applicationId);
    projectRepository.flush();
    outboxWriter.append(
        IssuerEventTypes.ISSUANCE_APPLICATION_SUBMITTED,
        projectId.toString(),
        new IssuanceApplicationEvent(
            applicationId.toString(),
            request.reviewId().toString(),
            projectId.toString(),
            companyId.toString(),
            request.desiredQuantity(),
            request.desiredUnitPrice()));
    return new IssuanceApplicationResponse(applicationId.toString(), SUBMITTED);
  }
}
