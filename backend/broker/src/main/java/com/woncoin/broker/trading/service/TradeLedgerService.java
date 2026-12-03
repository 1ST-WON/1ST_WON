package com.woncoin.broker.trading.service;

import com.woncoin.broker.blockchain.service.SettlementOperations.ConfirmedTransfer;
import com.woncoin.broker.trading.repository.TradeLedgerRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.ErrorCode;
import java.util.UUID;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class TradeLedgerService {
  private final TradeLedgerRepository repository;

  @Transactional
  public void apply(
      String tradeId, ConfirmedTransfer evidence, UUID securityId, UUID snapshotId, long baseline) {
    long currentVersion = repository.lockVersion(securityId);
    var trade =
        repository
            .lockTrade(tradeId, evidence)
            .orElseThrow(() -> new BusinessException(Failure.INVALID));
    if (!trade.securityId().equals(securityId)
        || !trade.quantity().equals(evidence.quantity())
        || trade.buyer().equals(trade.seller())
        || !repository.snapshotBasisMatches(
            snapshotId, securityId, evidence.blockHash(), baseline)) {
      throw new BusinessException(Failure.INVALID);
    }
    if ("COMPLETED".equals(trade.executionStatus()) && "SETTLED".equals(trade.cashStatus())) {
      if (!repository.snapshotMatches(snapshotId, securityId, true)) {
        throw new BusinessException(Failure.INVALID);
      }
      return;
    }
    if (currentVersion != baseline
        || !"RESERVED".equals(trade.cashStatus())
        || "COMPLETED".equals(trade.executionStatus())
        || !repository.snapshotMatches(snapshotId, securityId, false)
        || !repository.reservationsMatch(trade)) {
      throw new BusinessException(Failure.INVALID);
    }
    long version = repository.advanceVersion(securityId, currentVersion);
    if (!repository.moveCash(trade)
        || !repository.moveRights(trade, evidence, version)
        || !repository.snapshotMatches(snapshotId, securityId, true)) {
      throw new BusinessException(Failure.INVALID);
    }
    if (!repository.complete(trade, evidence.operationId())) {
      throw new BusinessException(Failure.INVALID);
    }
  }

  @Getter
  @RequiredArgsConstructor
  private enum Failure implements ErrorCode {
    INVALID(HttpStatus.CONFLICT, "COMMON-005", "결제 예약과 대사 증빙을 다시 확인해 주세요.");

    private final HttpStatus status;
    private final String code;
    private final String detail;
  }
}
