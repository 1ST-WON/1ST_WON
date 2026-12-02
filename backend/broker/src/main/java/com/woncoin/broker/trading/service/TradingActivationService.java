package com.woncoin.broker.trading.service;

import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.broker.trading.dto.TradingActivation.Request;
import com.woncoin.broker.trading.dto.TradingActivation.Response;
import com.woncoin.broker.trading.repository.TradingActivationRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.ErrorCode;
import java.time.Clock;
import java.util.UUID;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class TradingActivationService {

  private final TradingActivationRepository repository;
  private final TradingSupportApprovalVerifier approvalVerifier;
  private final BrokerIdempotencyService idempotency;
  private final BrokerStaffAccess staff;
  private final Clock clock;

  @Transactional
  public Response activate(String actor, String key, UUID id, Request request) {
    staff.requireActiveStaff(actor);
    return idempotency.execute(
        actor,
        "/api/v1/securities/" + id + "/trading-activations",
        key,
        request,
        HttpStatus.OK,
        Response.class,
        () -> openTrading(id, request));
  }

  private Response openTrading(UUID id, Request request) {
    var security =
        repository
            .lockSecurity(id)
            .orElseThrow(() -> new BusinessException(TradingError.NOT_FOUND));
    if (security.version() != request.expectedVersion()
        || !"ISSUED".equals(security.lifecycleStatus())
        || !"NOT_OPEN".equals(security.tradingStatus())) {
      throw new BusinessException(TradingError.CONFLICT);
    }

    if (!repository.isIssuanceReconciled(id)) {
      throw new BusinessException(TradingError.REQUIREMENTS_NOT_MET);
    }
    if (!approvalVerifier.isConfigured()) {
      throw new BusinessException(TradingError.APPROVAL_SOURCE_UNAVAILABLE);
    }
    if (!approvalVerifier.isApproved(id, request.supportReference())) {
      throw new BusinessException(TradingError.REQUIREMENTS_NOT_MET);
    }
    return repository.open(id, clock.instant());
  }

  @Getter
  @RequiredArgsConstructor
  private enum TradingError implements ErrorCode {
    NOT_FOUND(HttpStatus.NOT_FOUND, "COMMON-004", "종목을 찾을 수 없습니다."),
    CONFLICT(HttpStatus.CONFLICT, "COMMON-005", "종목 상태 또는 버전이 일치하지 않습니다."),
    REQUIREMENTS_NOT_MET(
        HttpStatus.UNPROCESSABLE_CONTENT, "COMMON-007", "발행 대사 또는 거래지원 승인 요건이 충족되지 않았습니다."),
    APPROVAL_SOURCE_UNAVAILABLE(
        HttpStatus.SERVICE_UNAVAILABLE, "COMMON-009", "모의 거래지원 승인 설정이 준비되지 않았습니다.");

    private final HttpStatus status;
    private final String code;
    private final String detail;
  }
}
