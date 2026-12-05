package com.woncoin.issuer.distribution.service;

import com.woncoin.common.idempotency.IdempotencyService;
import com.woncoin.issuer.distribution.dto.PayoutRequest;
import com.woncoin.issuer.distribution.dto.PayoutRequestResponse;
import com.woncoin.issuer.global.client.BrokerIssuerReportClient;
import com.woncoin.issuer.report.service.ReportAccessService;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

// 사용자 확인에서 거절되면 Broker를 부르지 않는다. 회차의 사업은 트랜잭션(사용자 행 잠금) 전에 확인한다.
@Service
@RequiredArgsConstructor
public class PayoutRequestService {

  private final ReportAccessService access;
  private final BrokerIssuerReportClient broker;
  private final PayoutRequestRecorder recorder;

  public PayoutRequestResponse request(
      long userId, String key, UUID roundId, PayoutRequest request) {
    IdempotencyService.requireValidKey(key);
    access.requireActiveUser(userId);
    UUID projectId = broker.project("distributions", roundId);
    return recorder.request(userId, key, roundId, projectId, request.expectedVersion());
  }
}
