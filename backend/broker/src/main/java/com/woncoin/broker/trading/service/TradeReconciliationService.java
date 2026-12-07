package com.woncoin.broker.trading.service;

import com.woncoin.broker.blockchain.service.SettlementOperations.ConfirmedTransfer;
import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.broker.trading.dto.ExecutionApi.Page;
import com.woncoin.broker.trading.dto.ReconciliationApi.Case;
import com.woncoin.broker.trading.dto.ReconciliationApi.CaseStatus;
import com.woncoin.broker.trading.dto.ReconciliationApi.Filter;
import com.woncoin.broker.trading.dto.ReconciliationApi.Retry;
import com.woncoin.broker.trading.repository.ReconciliationRepository;
import com.woncoin.broker.trading.repository.ReconciliationRepository.Job;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.ErrorCode;
import java.util.UUID;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class TradeReconciliationService {
  private final BrokerStaffAccess staff;
  private final BrokerIdempotencyService idempotency;
  private final ReconciliationRepository repository;
  private final TradeLedgerService ledger;

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Page<Case> list(String actor, Filter filter) {
    staff.requireActiveStaff(actor);
    return repository.list(filter);
  }

  @Transactional(readOnly = true)
  public Case get(String actor, UUID caseId) {
    staff.requireActiveStaff(actor);
    return repository.find(caseId).orElseThrow(() -> new BusinessException(Failure.MISSING));
  }

  @Transactional
  public Case request(String actor, String key, UUID caseId, Retry request) {
    staff.requireActiveStaff(actor);
    return idempotency.execute(
        actor,
        "/api/v1/reconciliation-cases/" + caseId + "/retries",
        key,
        request,
        HttpStatus.ACCEPTED,
        Case.class,
        () -> {
          var target =
              repository.lock(caseId).orElseThrow(() -> new BusinessException(Failure.MISSING));
          if (!target.retryable()) {
            throw new BusinessException(Failure.NOT_RETRYABLE);
          }
          if (!repository.queued(caseId)) {
            repository.enqueue(caseId, Long.parseLong(actor), request.reason());
          }
          return repository.find(caseId).orElseThrow(() -> new BusinessException(Failure.MISSING));
        });
  }

  @Transactional
  public void apply(Job job, ConfirmedTransfer evidence) {
    var target =
        repository.lock(job.caseId()).orElseThrow(() -> new BusinessException(Failure.MISSING));
    if (!repository.pending(job)) {
      return;
    }
    if (!target.retryable()
        || !target.operationId().equals(evidence.operationId())
        || !target.blockHash().equals(evidence.blockHash())) {
      throw new BusinessException(Failure.NOT_RETRYABLE);
    }
    ledger.apply(
        job.tradeId(), evidence, target.securityId(), target.snapshotId(), target.version());
    repository.finish(job, CaseStatus.RESOLVED, "RETRY_APPLIED", "확정 증빙과 계좌부 잔고가 일치합니다.");
  }

  @Transactional
  public void hold(Job job) {
    var target =
        repository.lock(job.caseId()).orElseThrow(() -> new BusinessException(Failure.MISSING));
    if (target.status() != CaseStatus.RESOLVED) {
      repository.finish(job, CaseStatus.ON_HOLD, "RETRY_HELD", "확정 증빙 또는 결제 예약을 다시 확인해야 합니다.");
    }
  }

  @Getter
  @RequiredArgsConstructor
  private enum Failure implements ErrorCode {
    MISSING(HttpStatus.NOT_FOUND, "COMMON-004", "대사 사례를 찾을 수 없습니다."),
    NOT_RETRYABLE(HttpStatus.CONFLICT, "COMMON-005", "현재 사례는 DB 복구를 요청할 수 없습니다.");

    private final HttpStatus status;
    private final String code;
    private final String detail;
  }
}
