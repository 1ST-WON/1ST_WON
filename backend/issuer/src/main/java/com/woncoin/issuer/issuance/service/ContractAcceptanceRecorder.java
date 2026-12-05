package com.woncoin.issuer.issuance.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.idempotency.IdempotencyService;
import com.woncoin.common.integration.OutboxWriter;
import com.woncoin.issuer.global.client.BrokerIssuerReportClient;
import com.woncoin.issuer.global.outbox.IssuerEventTypes;
import com.woncoin.issuer.issuance.dto.Contract;
import com.woncoin.issuer.issuance.dto.ContractAcceptedEvent;
import com.woncoin.issuer.project.service.ProjectMembershipService;
import java.time.Clock;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// 계약 상태 확인은 새 요청에서만 한다. 같은 키 재요청은 Broker가 동의를 반영해 ACCEPTED가 된 뒤에도 처음 응답을 돌려줘야 해서다.
// 확인과 편지 저장 사이에 Broker 계약이 바뀌면 Broker가 편지를 기록만 하고 반영하지 않는다(02 Broker 담당자용 계약).
@Service
@RequiredArgsConstructor
public class ContractAcceptanceRecorder {

  private static final String ROUTE = "/api/v1/contracts/{id}/acceptances";

  private final ProjectMembershipService membership;
  private final BrokerIssuerReportClient broker;
  private final IdempotencyService idempotencyService;
  private final OutboxWriter outboxWriter;
  private final Clock clock;

  @Transactional
  public Contract accept(long userId, String key, UUID contractId, UUID projectId, long version) {
    membership.lockMemberProject(userId, projectId);
    return idempotencyService.execute(
        String.valueOf(userId),
        ROUTE,
        key,
        Map.of("contractId", contractId, "version", version),
        HttpStatus.ACCEPTED,
        Contract.class,
        () -> {
          Contract current = ContractService.currentContract(broker, projectId);
          if (!current.isCurrentProposal(contractId, version)) {
            throw new BusinessException(CommonErrorCode.STATE_CONFLICT);
          }
          outboxWriter.append(
              IssuerEventTypes.CONTRACT_ACCEPTED,
              projectId.toString(),
              new ContractAcceptedEvent(
                  contractId.toString(),
                  projectId.toString(),
                  version,
                  String.valueOf(userId),
                  clock.instant()));
          return new Contract(
              contractId, current.version(), current.terms(), current.status(), null);
        });
  }
}
