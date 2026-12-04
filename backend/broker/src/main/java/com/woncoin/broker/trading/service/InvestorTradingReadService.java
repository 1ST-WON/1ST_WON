package com.woncoin.broker.trading.service;

import com.woncoin.broker.trading.dto.InvestorTradingRead.Cash;
import com.woncoin.broker.trading.dto.InvestorTradingRead.Page;
import com.woncoin.broker.trading.dto.InvestorTradingRead.Position;
import com.woncoin.broker.trading.dto.InvestorTradingRead.Security;
import com.woncoin.broker.trading.dto.InvestorTradingRead.TradingStatus;
import com.woncoin.broker.trading.repository.InvestorTradingReadRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.ErrorCode;
import java.time.Clock;
import java.util.UUID;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class InvestorTradingReadService {
  private final InvestorTradingReadRepository repository;
  private final Clock clock;

  public Cash cash(long actor, UUID id) {
    return repository.cash(account(actor, id));
  }

  public Page<Position> positions(long actor, UUID id, int page, int size) {
    return repository.positions(account(actor, id), clock.instant(), page, size);
  }

  public Position position(long actor, UUID id, UUID security) {
    return repository
        .position(account(actor, id), security, clock.instant())
        .orElseThrow(() -> new BusinessException(Failure.NOT_FOUND));
  }

  public Page<Security> securities(TradingStatus status, int page, int size) {
    return repository.securities(status, page, size);
  }

  public Security security(UUID id) {
    return repository.security(id).orElseThrow(() -> new BusinessException(Failure.NOT_FOUND));
  }

  private UUID account(long actor, UUID requested) {
    var owned = repository.accounts(actor, requested);
    if (owned.isEmpty()) {
      throw new BusinessException(Failure.NOT_FOUND);
    }
    if (owned.size() > 1) {
      throw new BusinessException(Failure.ACCOUNT_REQUIRED);
    }
    return owned.getFirst();
  }

  @Getter
  @RequiredArgsConstructor
  private enum Failure implements ErrorCode {
    NOT_FOUND(HttpStatus.NOT_FOUND, "COMMON-004", "조회 대상을 찾을 수 없습니다."),
    ACCOUNT_REQUIRED(HttpStatus.BAD_REQUEST, "COMMON-001", "조회할 계좌를 지정해 주세요.");

    private final HttpStatus status;
    private final String code;
    private final String detail;
  }
}
