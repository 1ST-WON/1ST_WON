package com.woncoin.broker.trading.service;

import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.broker.trading.TradeAmounts;
import com.woncoin.broker.trading.dto.ExecutionApi.Page;
import com.woncoin.broker.trading.dto.OrderApi.Cancel;
import com.woncoin.broker.trading.dto.OrderApi.Cancellation;
import com.woncoin.broker.trading.dto.OrderApi.Create;
import com.woncoin.broker.trading.dto.OrderApi.InvestorOrder;
import com.woncoin.broker.trading.dto.OrderApi.OrderStatus;
import com.woncoin.broker.trading.dto.OrderApi.Side;
import com.woncoin.broker.trading.dto.OrderApi.StaffFilter;
import com.woncoin.broker.trading.dto.OrderApi.StaffOrder;
import com.woncoin.broker.trading.repository.ExecutionRepository;
import com.woncoin.broker.trading.repository.OrderRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.ErrorCode;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.util.UUID;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class OrderService {
  private static final String ORDERS = "/api/v1/internal/mts/orders";
  private final OrderRepository orders;
  private final ExecutionRepository executions;
  private final BrokerIdempotencyService idempotency;
  private final BrokerStaffAccess staff;

  @Transactional
  public InvestorOrder create(long actor, String key, Create input) {
    return idempotency.execute(
        "mts:" + actor,
        ORDERS,
        key,
        input,
        HttpStatus.ACCEPTED,
        InvestorOrder.class,
        () -> createOrder(actor, input));
  }

  private InvestorOrder createOrder(long actor, Create input) {
    var security =
        executions
            .lockSecurity(input.securityId())
            .orElseThrow(() -> new BusinessException(Failure.MISSING));
    if (!security.open()) {
      throw new BusinessException(Failure.TRADING_CLOSED);
    }
    if (!orders.eligible(actor, input.accountId())) {
      throw new BusinessException(Failure.ACCOUNT);
    }
    BigInteger quantity = new BigInteger(input.quantity());
    if (quantity.bitLength() > 256) {
      throw new BusinessException(Failure.INVALID);
    }
    BigDecimal price = new BigDecimal(input.limitPrice());
    boolean cash = input.side() == Side.BUY;
    BigDecimal reserve = new BigDecimal(quantity);
    if (cash) {
      BigDecimal gross = price.multiply(reserve);
      reserve = gross.add(TradeAmounts.fee(gross, security.feeRateBps()));
      if (reserve.compareTo(TradeAmounts.MAX_WON) > 0) {
        throw new BusinessException(Failure.CASH_SHORT);
      }
    }
    if (!orders.changeReserved(input.accountId(), input.securityId(), cash, reserve)) {
      throw new BusinessException(cash ? Failure.CASH_SHORT : Failure.SECURITY_SHORT);
    }
    return requireInvestorOrder(actor, orders.create(input, quantity, price, reserve));
  }

  @Transactional
  public Cancellation cancel(long actor, String key, UUID orderId, Cancel input) {
    return idempotency.execute(
        "mts:" + actor,
        ORDERS + "/" + orderId + "/cancellations",
        key,
        input,
        HttpStatus.ACCEPTED,
        Cancellation.class,
        () -> cancelOrder(actor, orderId, input.expectedVersion()));
  }

  private Cancellation cancelOrder(long actor, UUID orderId, long expectedVersion) {
    UUID security =
        orders
            .ownedSecurity(actor, orderId)
            .orElseThrow(() -> new BusinessException(Failure.MISSING));
    executions.lockSecurity(security).orElseThrow(() -> new BusinessException(Failure.MISSING));
    var order =
        orders.lockOrder(actor, orderId).orElseThrow(() -> new BusinessException(Failure.MISSING));
    if (order.version() != expectedVersion
        || order.remaining().signum() <= 0
        || (order.status() != OrderStatus.OPEN && order.status() != OrderStatus.PARTIALLY_FILLED)) {
      throw new BusinessException(Failure.CANCEL_CONFLICT);
    }
    boolean cash = order.side() == Side.BUY;
    BigDecimal released = BigDecimal.ZERO;
    for (var reservation : executions.availableReservations(orderId, cash)) {
      if (reservation.available().signum() < 0) {
        throw new BusinessException(Failure.CANCEL_CONFLICT);
      }
      if (reservation.available().signum() > 0) {
        orders.subtractReservation(reservation.id(), cash, reservation.available());
        released = released.add(reservation.available());
      }
    }
    if ((!cash && released.compareTo(new BigDecimal(order.remaining())) != 0)
        || (released.signum() > 0
            && !orders.changeReserved(order.accountId(), security, cash, released.negate()))) {
      throw new BusinessException(Failure.CANCEL_CONFLICT);
    }
    UUID cancellation = orders.cancel(orderId, order.remaining());
    return new Cancellation(
        cancellation,
        OrderStatus.CANCELLED,
        order.remaining().toString(),
        orders.pendingQuantity(orderId));
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Page<InvestorOrder> investorOrders(long actor, OrderStatus status, int page, int size) {
    return orders.investorOrders(actor, status, page, size);
  }

  @Transactional(readOnly = true)
  public InvestorOrder investorOrder(long actor, UUID id) {
    return requireInvestorOrder(actor, id);
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Page<StaffOrder> staffOrders(String actor, StaffFilter filter) {
    staff.requireActiveStaff(actor);
    return orders.staffOrders(filter);
  }

  @Transactional(readOnly = true)
  public StaffOrder staffOrder(String actor, UUID id) {
    staff.requireActiveStaff(actor);
    return orders.staffOrder(id).orElseThrow(() -> new BusinessException(Failure.MISSING));
  }

  private InvestorOrder requireInvestorOrder(long actor, UUID id) {
    return orders
        .investorOrder(actor, id)
        .orElseThrow(() -> new BusinessException(Failure.MISSING));
  }

  @Getter
  @RequiredArgsConstructor
  private enum Failure implements ErrorCode {
    INVALID(HttpStatus.BAD_REQUEST, "COMMON-001", "주문 수량을 확인해 주세요."),
    ACCOUNT(HttpStatus.FORBIDDEN, "COMMON-003", "해당 계좌로 주문할 수 없습니다."),
    MISSING(HttpStatus.NOT_FOUND, "COMMON-004", "조회 대상을 찾을 수 없습니다."),
    CANCEL_CONFLICT(HttpStatus.CONFLICT, "COMMON-005", "현재 주문 버전과 취소 가능 잔량을 확인해 주세요."),
    SECURITY_SHORT(HttpStatus.UNPROCESSABLE_CONTENT, "TRADE-002", "매도 가능 수량이 부족합니다."),
    CASH_SHORT(HttpStatus.UNPROCESSABLE_CONTENT, "TRADE-003", "매수 가능 금액이 부족합니다."),
    TRADING_CLOSED(HttpStatus.CONFLICT, "TRADE-004", "거래 가능한 종목이 아닙니다.");

    private final HttpStatus status;
    private final String code;
    private final String detail;
  }
}
