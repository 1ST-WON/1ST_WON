package com.woncoin.issuer.distribution.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.idempotency.IdempotencyService;
import com.woncoin.common.integration.OutboxWriter;
import com.woncoin.issuer.distribution.dto.DistributionRound;
import com.woncoin.issuer.distribution.dto.PayoutRequestResponse;
import com.woncoin.issuer.distribution.dto.PayoutRequestedEvent;
import com.woncoin.issuer.distribution.repository.PayoutRequestRepository;
import com.woncoin.issuer.global.client.BrokerIssuerReportClient;
import com.woncoin.issuer.global.outbox.IssuerEventTypes;
import com.woncoin.issuer.project.service.ProjectMembershipService;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// 회차 확인은 새 요청에서만 한다. 같은 키 재요청은 Broker가 지급을 시작해 회차가 바뀐 뒤에도 처음 응답을 돌려줘야 해서다.
// 확인과 Broker 반영 사이에 회차가 바뀌면 Broker는 지급 요청 행을 만들지 않는다(02 Broker 담당자용 계약).
// 같은 회차·버전 기록을 Broker 확인보다 먼저 넣는다. 동시에 온 다른 멤버의 요청은 UNIQUE에서 앞 요청이 끝나기를 기다렸다가 422가 된다.
@Service
@RequiredArgsConstructor
public class PayoutRequestRecorder {

  private static final String ROUTE = "/api/v1/distributions/{id}/payout-requests";
  private static final String REQUESTED = "REQUESTED";

  private final ProjectMembershipService membership;
  private final BrokerIssuerReportClient broker;
  private final IdempotencyService idempotencyService;
  private final OutboxWriter outboxWriter;
  private final PayoutRequestRepository payoutRequests;

  @Transactional
  public PayoutRequestResponse request(
      long userId, String key, UUID roundId, UUID projectId, long expectedVersion) {
    UUID companyId = membership.lockMemberProject(userId, projectId);
    return idempotencyService.execute(
        String.valueOf(userId),
        ROUTE,
        key,
        Map.of("roundId", roundId, "expectedVersion", expectedVersion),
        HttpStatus.ACCEPTED,
        PayoutRequestResponse.class,
        () -> {
          UUID payoutRequestId = UUID.randomUUID();
          if (!payoutRequests.insertFirst(payoutRequestId, roundId, expectedVersion, projectId)) {
            throw new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION);
          }
          DistributionRound round =
              broker.single("distributions", roundId, projectId, DistributionRound.class);
          if (!round.isPayable(expectedVersion)) {
            throw new BusinessException(CommonErrorCode.STATE_CONFLICT);
          }
          outboxWriter.append(
              IssuerEventTypes.PAYOUT_REQUESTED,
              projectId.toString(),
              new PayoutRequestedEvent(
                  payoutRequestId.toString(),
                  roundId.toString(),
                  projectId.toString(),
                  expectedVersion,
                  companyId.toString()));
          return new PayoutRequestResponse(
              payoutRequestId.toString(), roundId.toString(), REQUESTED);
        });
  }
}
