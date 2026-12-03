package com.woncoin.broker.offering.service;

import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.broker.offering.dto.SettlementDtos.*;
import com.woncoin.broker.offering.repository.OfferingSettlementRepository;
import com.woncoin.broker.offering.repository.OfferingSettlementRepository.*;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.ErrorCode;
import java.math.BigInteger;
import java.time.Clock;
import java.time.DateTimeException;
import java.time.ZoneId;
import java.util.*;
import java.util.function.Supplier;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class OfferingSettlementService {
  private static final int INVESTOR_SHARE_BPS = 4000;
  private static final BigInteger BPS = BigInteger.valueOf(10000);
  private static final BigInteger MAX_WON = BigInteger.TEN.pow(19).subtract(BigInteger.ONE);
  private final OfferingSettlementRepository repository;
  private final BrokerIdempotencyService idempotency;
  private final BrokerStaffAccess staff;
  private final Clock clock;

  @Transactional
  public Allocation allocate(String actor, String key, UUID id, Allocate request) {
    return change(
        actor,
        key,
        "/offerings/" + id + "/allocation-runs",
        request,
        HttpStatus.CREATED,
        Allocation.class,
        () -> allocate(id, request));
  }

  private Allocation allocate(UUID offering, Allocate request) {
    var terms = terms(offering);
    if (terms.version() != request.expectedVersion()
        || !List.of("PUBLISHED", "OPEN", "CLOSED").contains(terms.status())
        || terms.closes() == null
        || clock.instant().isBefore(terms.closes())
        || repository.allocation(offering).isPresent()) throw new BusinessException(Failure.STATE);
    var orders = repository.orders(offering);
    var valid = orders.stream().filter(o -> "VALID".equals(o.status())).toList();
    BigInteger available =
        valid.stream().map(Order::quantity).reduce(BigInteger.ZERO, BigInteger::add);
    boolean met = available.compareTo(terms.target()) >= 0;
    Map<UUID, BigInteger> allocations = met ? allocateEqually(valid, terms.target()) : Map.of();
    BigInteger total = met ? terms.target() : BigInteger.ZERO;
    String status = met ? "CONFIRMED" : "FAILED";
    UUID run = repository.createAllocation(offering, terms.version(), available, total, status);
    for (var order : orders) {
      BigInteger allocated = allocations.getOrDefault(order.id(), BigInteger.ZERO);
      repository.addLine(run, order.id(), allocated);
      if (met)
        repository.subscriptionState(
            order.id(), allocated.signum() == 0 ? "NOT_ALLOCATED" : "ALLOCATED");
    }
    if (met) repository.offeringState(offering, "ALLOCATED");
    else settle(offering, run, terms, false);
    return new Allocation(run, available.toString(), total.toString(), status);
  }

  static Map<UUID, BigInteger> allocateEqually(List<Order> orders, BigInteger target) {
    BigInteger low = BigInteger.ZERO;
    BigInteger high = target;
    while (low.compareTo(high) < 0) {
      BigInteger mid = low.add(high).add(BigInteger.ONE).shiftRight(1);
      BigInteger demand =
          orders.stream()
              .map(order -> order.quantity().min(mid))
              .reduce(BigInteger.ZERO, BigInteger::add);
      if (demand.compareTo(target) <= 0) low = mid;
      else high = mid.subtract(BigInteger.ONE);
    }
    Map<UUID, BigInteger> result = new LinkedHashMap<>();
    BigInteger remaining = target;
    for (var order : orders) {
      BigInteger quantity = order.quantity().min(low);
      result.put(order.id(), quantity);
      remaining = remaining.subtract(quantity);
    }
    for (var order : orders) {
      if (remaining.signum() == 0) break;
      BigInteger quantity = result.get(order.id());
      if (quantity.compareTo(order.quantity()) < 0) {
        result.put(order.id(), quantity.add(BigInteger.ONE));
        remaining = remaining.subtract(BigInteger.ONE);
      }
    }
    return result;
  }

  @Transactional
  public Payment settle(String actor, String key, UUID offering, Settle request) {
    return change(
        actor,
        key,
        "/offerings/" + offering + "/payment-reconciliations",
        request,
        HttpStatus.CREATED,
        Payment.class,
        () -> {
          var terms = terms(offering);
          var allocation =
              repository
                  .allocation(offering)
                  .orElseThrow(() -> new BusinessException(Failure.MISSING));
          if (!allocation.allocationRunId().equals(request.allocationRunId()))
            throw new BusinessException(Failure.STATE);
          return repository
              .payment(offering)
              .orElseGet(() -> {
                if (!"ALLOCATED".equals(terms.status())) throw new BusinessException(Failure.STATE);
                return settle(offering, allocation.allocationRunId(), terms, true);
              });
        });
  }

  private Payment settle(UUID offering, UUID run, Terms terms, boolean allocationConfirmed) {
    var lines = repository.lines(run);
    BigInteger payableUnits =
        lines.stream()
            .filter(line ->
                line.order().margin().compareTo(terms.price().multiply(line.allocated())) >= 0)
            .map(AllocationLine::allocated)
            .reduce(BigInteger.ZERO, BigInteger::add);
    boolean funded = allocationConfirmed && terms.target().equals(payableUnits);
    BigInteger refundTotal = BigInteger.ZERO;
    for (var line : lines) {
      var order = line.order();
      BigInteger quantity = funded ? line.allocated() : BigInteger.ZERO;
      BigInteger paid = quantity.multiply(terms.price());
      BigInteger refund = order.margin().subtract(paid);
      if (refund.signum() < 0
          || (order.margin().signum() > 0
              && !repository.consume(order.account(), order.margin(), paid)))
        throw new BusinessException(Failure.RESERVATION);
      String status =
          paid.signum() == 0 ? "REFUNDED" : refund.signum() == 0 ? "PAID" : "PARTIALLY_REFUNDED";
      repository.pay(run, line, quantity, paid, refund, status);
      repository.subscriptionState(
          order.id(),
          !funded ? "CANCELLED" : quantity.signum() > 0 ? "COMPLETED" : "NOT_ALLOCATED");
      refundTotal = refundTotal.add(refund);
    }
    if (refundTotal.compareTo(MAX_WON) > 0) throw new BusinessException(Failure.INVALID);
    repository.offeringState(offering, funded ? "PAYMENT_CONFIRMED" : "CANCELLED");
    return repository.logPayment(
        run, funded ? payableUnits : BigInteger.ZERO, refundTotal, funded ? "CONFIRMED" : "FAILED");
  }

  @Transactional
  public Registration register(String actor, String key, UUID offering, Register request) {
    return change(
        actor,
        key,
        "/offerings/" + offering + "/electronic-registrations",
        request,
        HttpStatus.CREATED,
        Registration.class,
        () -> {
          var terms = terms(offering);
          var input =
              repository
                  .registrationInput(offering, request.paymentSettlementId())
                  .orElseThrow(() -> new BusinessException(Failure.AMOUNT));
          if (!terms.target().equals(input.paid())) throw new BusinessException(Failure.AMOUNT);
          return repository
              .registered(request.paymentSettlementId())
              .orElseGet(() ->
                  new Registration(
                      repository.register(input.run(), request.paymentSettlementId()),
                      "REQUESTED",
                      null));
        });
  }

  @Transactional
  public Registration decide(String actor, String key, UUID id, Decide request) {
    return change(
        actor,
        key,
        "/electronic-registrations/" + id + "/decisions",
        request,
        HttpStatus.OK,
        Registration.class,
        () -> {
          var input =
              repository
                  .lockRegistration(id)
                  .orElseThrow(() -> new BusinessException(Failure.MISSING));
          if (!"REQUESTED".equals(input.state())) throw new BusinessException(Failure.STATE);
          BigInteger approved =
              request.approvedQuantity() == null
                  ? null
                  : new BigInteger(request.approvedQuantity());
          if (request.decision() == Decision.APPROVED && !input.paid().equals(approved))
            throw new BusinessException(Failure.AMOUNT);
          if (request.decision() == Decision.REJECTED && approved != null && approved.signum() != 0)
            throw new BusinessException(Failure.INVALID);
          return repository.decide(id, request, approved);
        });
  }

  @Transactional
  public Payout funding(String actor, String key, UUID security, Funding request) {
    return change(
        actor,
        key,
        "/securities/" + security + "/funding-payouts",
        request,
        HttpStatus.ACCEPTED,
        Payout.class,
        () -> {
          lockSecurity(security);
          BigInteger gross =
              repository
                  .gross(security, request.issuanceId())
                  .orElseThrow(() -> new BusinessException(Failure.STATE));
          if (gross.compareTo(MAX_WON) > 0) throw new BusinessException(Failure.INVALID);
          return repository
              .payout(request.issuanceId())
              .orElseGet(() ->
                  repository.payout(
                      request.issuanceId(),
                      gross,
                      gross.multiply(BigInteger.valueOf(200)).divide(BPS)));
        });
  }

  @Transactional
  public Distribution distribution(String actor, String key, UUID security, Distribute request) {
    return change(
        actor,
        key,
        "/securities/" + security + "/distribution-rounds",
        request,
        HttpStatus.CREATED,
        Distribution.class,
        () -> {
          lockSecurity(security);
          try {
            ZoneId.of(request.timezone());
          } catch (DateTimeException e) {
            throw new BusinessException(Failure.INVALID);
          }
          if (request.recordAt().isAfter(clock.instant())
              || !repository.approvedReport(security, request.reportId()))
            throw new BusinessException(Failure.STATE);
          if (repository.distributionExists(security, request.reportId()))
            throw new BusinessException(Failure.STATE);
          var snapshot =
              repository
                  .snapshot(security, request.recordAt())
                  .orElseThrow(() -> new BusinessException(Failure.STATE));
          BigInteger pot = new BigInteger(request.distributableAmount());
          var holdings = repository.holdings(snapshot.id());
          BigInteger total = snapshot.supply();
          if (total.signum() == 0)
            return repository.distribute(
                security, request, snapshot.id(), pot, INVESTOR_SHARE_BPS, "ON_HOLD");
          BigInteger numerator = pot.multiply(BigInteger.valueOf(INVESTOR_SHARE_BPS));
          BigInteger denominator = total.multiply(BPS);
          var amounts =
              holdings.stream()
                  .map(holder -> numerator.multiply(holder.units()).divide(denominator))
                  .toList();
          boolean zero = amounts.stream().allMatch(amount -> amount.signum() == 0);
          var round =
              repository.distribute(
                  security,
                  request,
                  snapshot.id(),
                  pot,
                  INVESTOR_SHARE_BPS,
                  zero ? "COMPLETED" : "CALCULATED");
          for (int i = 0; i < holdings.size(); i++)
            repository.distributionLine(round.roundId(), holdings.get(i), amounts.get(i));
          BigInteger issuer =
              pot.subtract(amounts.stream().reduce(BigInteger.ZERO, BigInteger::add));
          return new Distribution(
              round.roundId(), round.snapshotId(), round.status(), issuer.toString());
        });
  }

  @Transactional(readOnly = true)
  public Allocation allocation(String actor, UUID id) {
    staff.requireActiveStaff(actor);
    return repository.allocation(id).orElseThrow(() -> new BusinessException(Failure.MISSING));
  }

  @Transactional(readOnly = true)
  public Payment payment(String actor, UUID id) {
    staff.requireActiveStaff(actor);
    return repository.payment(id).orElseThrow(() -> new BusinessException(Failure.MISSING));
  }

  @Transactional(readOnly = true)
  public Registration registration(String actor, UUID id) {
    staff.requireActiveStaff(actor);
    return repository.registration(id).orElseThrow(() -> new BusinessException(Failure.MISSING));
  }

  @Transactional(readOnly = true)
  public Payout fundingResult(String actor, UUID security, UUID payout) {
    staff.requireActiveStaff(actor);
    return repository
        .fundingResult(security, payout)
        .orElseThrow(() -> new BusinessException(Failure.MISSING));
  }

  private Terms terms(UUID id) {
    return repository.lockOffering(id).orElseThrow(() -> new BusinessException(Failure.MISSING));
  }

  private void lockSecurity(UUID id) {
    if (!repository.lockSecurity(id)) throw new BusinessException(Failure.MISSING);
  }

  private <T> T change(
      String actor,
      String key,
      String route,
      Object request,
      HttpStatus status,
      Class<T> type,
      Supplier<T> action) {
    staff.requireActiveStaff(actor);
    return idempotency.execute(actor, route, key, request, status, type, action);
  }

  @Getter
  @RequiredArgsConstructor
  private enum Failure implements ErrorCode {
    INVALID(HttpStatus.BAD_REQUEST, "COMMON-001", "입력값 또는 금액 범위를 확인해 주세요."),
    MISSING(HttpStatus.NOT_FOUND, "COMMON-004", "요청한 업무 대상을 찾을 수 없습니다."),
    STATE(HttpStatus.CONFLICT, "COMMON-005", "업무 상태 또는 버전이 일치하지 않습니다."),
    RESERVATION(HttpStatus.CONFLICT, "COMMON-005", "청약 증거금과 예약 잔액이 일치하지 않습니다."),
    AMOUNT(HttpStatus.UNPROCESSABLE_CONTENT, "ISSUE-002", "승인 수량과 최종 납입 수량이 일치하지 않습니다.");
    private final HttpStatus status;
    private final String code;
    private final String detail;
  }
}
