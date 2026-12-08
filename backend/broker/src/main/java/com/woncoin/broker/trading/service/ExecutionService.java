package com.woncoin.broker.trading.service;

import com.woncoin.broker.blockchain.service.SettlementOperations.ReservedExecution;
import com.woncoin.broker.blockchain.service.SettlementOperations.ReservedExecutions;
import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.broker.trading.TradeAmounts;
import com.woncoin.broker.trading.dto.ExecutionApi.ExecutionStatus;
import com.woncoin.broker.trading.dto.ExecutionApi.HistoryFilter;
import com.woncoin.broker.trading.dto.ExecutionApi.InvestorExecution;
import com.woncoin.broker.trading.dto.ExecutionApi.Page;
import com.woncoin.broker.trading.dto.ExecutionApi.PageFilter;
import com.woncoin.broker.trading.dto.ExecutionApi.Position;
import com.woncoin.broker.trading.dto.ExecutionApi.Request;
import com.woncoin.broker.trading.dto.ExecutionApi.RightsEvent;
import com.woncoin.broker.trading.dto.ExecutionApi.StaffExecution;
import com.woncoin.broker.trading.dto.ExecutionApi.StaffFilter;
import com.woncoin.broker.trading.dto.ExecutionApi.Status;
import com.woncoin.broker.trading.repository.ExecutionRepository;
import com.woncoin.broker.trading.repository.ExecutionRepository.Order;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.ErrorCode;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.util.List;
import java.util.UUID;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ExecutionService implements ReservedExecutions {
  private final BrokerStaffAccess staff;
  private final BrokerIdempotencyService idempotency;
  private final ExecutionRepository repository;

  @Transactional
  public Status accept(String actor, String key, Request input) {
    staff.requireActiveStaff(actor);
    return idempotency.execute(
        actor,
        "/api/v1/executions",
        key,
        input,
        HttpStatus.ACCEPTED,
        Status.class,
        () -> accept(input));
  }

  @Transactional(readOnly = true)
  public Status get(String actor, String tradeId) {
    staff.requireActiveStaff(actor);
    return requireStatus(tradeId);
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Page<StaffExecution> staffExecutions(String actor, StaffFilter filter) {
    staff.requireActiveStaff(actor);
    return repository.staffExecutions(filter);
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Page<InvestorExecution> investorExecutions(
      long actor, UUID order, UUID security, ExecutionStatus status, int page, int size) {
    return repository.investorExecutions(actor, order, security, status, page, size);
  }

  @Transactional(readOnly = true)
  public InvestorExecution investorExecution(long actor, String tradeId) {
    return repository
        .investorExecution(actor, tradeId)
        .orElseThrow(() -> new BusinessException(Failure.NOT_FOUND));
  }

  @Override
  @Transactional(readOnly = true)
  public ReservedExecution requireReserved(String tradeId) {
    return repository
        .findReservedExecution(tradeId)
        .orElseThrow(() -> new BusinessException(Failure.RESERVATION_MISSING));
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Page<Position> positions(String actor, UUID securityId, PageFilter filter) {
    staff.requireActiveStaff(actor);
    requireSecurity(securityId);
    return repository.positions(securityId, filter);
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Page<RightsEvent> history(String actor, UUID securityId, HistoryFilter filter) {
    staff.requireActiveStaff(actor);
    requireSecurity(securityId);
    if (filter.from() != null && filter.to() != null && !filter.from().isBefore(filter.to())) {
      throw new BusinessException(Failure.INVALID);
    }
    return repository.history(securityId, filter);
  }

  private Status accept(Request input) {
    repository.lockTrade(input.tradeId());
    var previous = repository.findInput(input.tradeId());
    if (previous.isPresent()) {
      if (!previous.get().equals(input)) {
        throw new BusinessException(Failure.CONFLICT);
      }
      return requireStatus(input.tradeId());
    }

    var security =
        repository
            .lockSecurity(input.securityId())
            .orElseThrow(() -> new BusinessException(Failure.NOT_FOUND));
    if (!security.open()) {
      throw new BusinessException(Failure.TRADING_CLOSED);
    }
    List<Order> orders = repository.lockOrders(input.buyOrderId(), input.sellOrderId());
    Order buy = requireOrder(orders, input.buyOrderId(), "BUY");
    Order sell = requireOrder(orders, input.sellOrderId(), "SELL");
    if (!buy.securityId().equals(input.securityId())
        || !sell.securityId().equals(input.securityId())) {
      throw new BusinessException(Failure.SECURITY_MISMATCH);
    }
    BigInteger quantity = new BigInteger(input.quantity());
    BigDecimal price = new BigDecimal(input.price());
    if (buy.accountId().equals(sell.accountId())
        || !buy.institutionId().equals(sell.institutionId())
        || !buy.eligible()
        || !sell.eligible()
        || price.compareTo(buy.limit()) > 0
        || price.compareTo(sell.limit()) < 0) {
      throw new BusinessException(Failure.INVALID);
    }
    if (buy.remaining().compareTo(quantity) < 0 || sell.remaining().compareTo(quantity) < 0) {
      throw new BusinessException(Failure.OVERFILL);
    }

    BigDecimal gross = price.multiply(new BigDecimal(quantity));
    BigDecimal fee = TradeAmounts.fee(gross, security.feeRateBps());
    BigDecimal cash = gross.add(fee);
    if (cash.compareTo(TradeAmounts.MAX_WON) > 0) {
      throw new BusinessException(Failure.CASH_SHORT);
    }

    UUID execution = repository.insertExecution(input, quantity, price);
    allocate(execution, buy.id(), cash, true);
    allocate(execution, sell.id(), new BigDecimal(quantity), false);
    repository.reserveCashSettlement(execution, gross, fee);
    repository.recordFill(buy.id(), quantity);
    repository.recordFill(sell.id(), quantity);
    return requireStatus(input.tradeId());
  }

  private void allocate(UUID execution, UUID order, BigDecimal required, boolean cash) {
    BigDecimal remaining = required;
    for (var reservation : repository.availableReservations(order, cash)) {
      BigDecimal allocated = reservation.available().min(remaining);
      if (allocated.signum() > 0) {
        repository.reserve(execution, reservation.id(), allocated, cash);
        remaining = remaining.subtract(allocated);
        if (remaining.signum() == 0) {
          return;
        }
      }
    }
    throw new BusinessException(cash ? Failure.CASH_SHORT : Failure.SECURITY_SHORT);
  }

  private Order requireOrder(List<Order> orders, UUID id, String side) {
    return orders.stream()
        .filter(order -> order.id().equals(id) && order.side().equals(side))
        .filter(order -> List.of("OPEN", "PARTIALLY_FILLED").contains(order.status()))
        .findFirst()
        .orElseThrow(() -> new BusinessException(Failure.INVALID));
  }

  private Status requireStatus(String tradeId) {
    return repository
        .findStatus(tradeId)
        .orElseThrow(() -> new BusinessException(Failure.NOT_FOUND));
  }

  private void requireSecurity(UUID securityId) {
    if (!repository.securityExists(securityId)) {
      throw new BusinessException(Failure.NOT_FOUND);
    }
  }

  @Getter
  @RequiredArgsConstructor
  private enum Failure implements ErrorCode {
    INVALID(HttpStatus.BAD_REQUEST, "COMMON-001", "체결 조건을 확인해 주세요."),
    NOT_FOUND(HttpStatus.NOT_FOUND, "COMMON-004", "조회 대상을 찾을 수 없습니다."),
    CONFLICT(HttpStatus.CONFLICT, "TRADE-001", "기존 체결과 요청 내용이 다릅니다."),
    TRADING_CLOSED(HttpStatus.CONFLICT, "TRADE-004", "거래 가능한 종목이 아닙니다."),
    SECURITY_MISMATCH(HttpStatus.UNPROCESSABLE_CONTENT, "TRADE-007", "체결과 주문의 종목이 다릅니다."),
    OVERFILL(HttpStatus.UNPROCESSABLE_CONTENT, "TRADE-006", "주문 잔량을 초과했습니다."),
    CASH_SHORT(HttpStatus.UNPROCESSABLE_CONTENT, "TRADE-003", "매수 원화 예약이 부족합니다."),
    SECURITY_SHORT(HttpStatus.UNPROCESSABLE_CONTENT, "TRADE-002", "매도 좌수 예약이 부족합니다."),
    RESERVATION_MISSING(HttpStatus.CONFLICT, "TRADE-008", "처리할 수 있는 체결 예약이 없습니다.");

    private final HttpStatus status;
    private final String code;
    private final String detail;
  }
}
