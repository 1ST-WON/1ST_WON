package com.woncoin.issuer.issuance.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.idempotency.IdempotencyService;
import com.woncoin.common.integration.OutboxWriter;
import com.woncoin.issuer.global.client.BrokerIssuerReportClient;
import com.woncoin.issuer.global.outbox.IssuerEventTypes;
import com.woncoin.issuer.issuance.dto.Contract;
import com.woncoin.issuer.issuance.dto.ContractRejectedEvent;
import com.woncoin.issuer.issuance.dto.ContractRejectionRequest;
import com.woncoin.issuer.issuance.dto.ContractRejectionResponse;
import com.woncoin.issuer.project.service.ProjectMembershipService;
import java.time.Clock;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// 동의(ContractAcceptanceRecorder)와 같은 순서다. 동의와 거절이 함께 가면 Broker가 먼저 반영한 쪽만 남긴다(02 Broker 담당자용 계약).
@Service
@RequiredArgsConstructor
public class ContractRejectionRecorder {

  private static final String ROUTE = "/api/v1/contracts/{id}/rejections";

  private final ProjectMembershipService membership;
  private final BrokerIssuerReportClient broker;
  private final IdempotencyService idempotencyService;
  private final OutboxWriter outboxWriter;
  private final Clock clock;

  @Transactional
  public ContractRejectionResponse reject(
      long userId, String key, UUID contractId, UUID projectId, ContractRejectionRequest request) {
    membership.lockMemberProject(userId, projectId);
    return idempotencyService.execute(
        String.valueOf(userId),
        ROUTE,
        key,
        Map.of("contractId", contractId, "request", request),
        HttpStatus.ACCEPTED,
        ContractRejectionResponse.class,
        () -> {
          Contract current = ContractService.currentContract(broker, projectId);
          if (!current.isCurrentProposal(contractId, request.version())) {
            throw new BusinessException(CommonErrorCode.STATE_CONFLICT);
          }
          outboxWriter.append(
              IssuerEventTypes.CONTRACT_REJECTED,
              projectId.toString(),
              new ContractRejectedEvent(
                  contractId.toString(),
                  projectId.toString(),
                  request.version(),
                  String.valueOf(userId),
                  clock.instant(),
                  request.reason()));
          return new ContractRejectionResponse(contractId, current.version(), current.status());
        });
  }
}
