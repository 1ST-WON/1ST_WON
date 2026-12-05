package com.woncoin.issuer.issuance.service;

import com.woncoin.common.idempotency.IdempotencyService;
import com.woncoin.issuer.global.client.BrokerIssuerReportClient;
import com.woncoin.issuer.issuance.dto.Contract;
import com.woncoin.issuer.issuance.dto.ContractAcceptanceRequest;
import com.woncoin.issuer.issuance.dto.ContractRejectionRequest;
import com.woncoin.issuer.issuance.dto.ContractRejectionResponse;
import com.woncoin.issuer.report.service.ReportAccessService;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

// 계약 원본은 Broker에 있어 조회는 Broker 내부 API로 읽고, 동의·거절은 확인 뒤 편지로 보낸다.
@Service
@RequiredArgsConstructor
public class ContractService {

  private final ReportAccessService access;
  private final BrokerIssuerReportClient broker;
  private final ContractAcceptanceRecorder recorder;
  private final ContractRejectionRecorder rejectionRecorder;

  public Contract current(long userId, UUID projectId) {
    access.requireActiveUser(userId);
    access.requireProject(userId, projectId);
    return currentContract(broker, projectId);
  }

  // 사용자 확인에서 거절되면 Broker를 부르지 않는다. 계약의 사업은 트랜잭션(사용자 행 잠금) 전에 확인한다.
  public Contract accept(
      long userId, String key, UUID contractId, ContractAcceptanceRequest request) {
    IdempotencyService.requireValidKey(key);
    access.requireActiveUser(userId);
    UUID projectId = broker.project("contracts", contractId);
    return recorder.accept(userId, key, contractId, projectId, request.version());
  }

  public ContractRejectionResponse reject(
      long userId, String key, UUID contractId, ContractRejectionRequest request) {
    IdempotencyService.requireValidKey(key);
    access.requireActiveUser(userId);
    UUID projectId = broker.project("contracts", contractId);
    return rejectionRecorder.reject(userId, key, contractId, projectId, request);
  }

  static Contract currentContract(BrokerIssuerReportClient broker, UUID projectId) {
    return broker.report("projects", projectId, "contracts", projectId, Map.of(), Contract.class);
  }
}
