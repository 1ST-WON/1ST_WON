package com.woncoin.broker.subscription.service;

import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.subscription.dto.InvestorSubscriptions.*;
import com.woncoin.broker.subscription.repository.InvestorSubscriptionRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.ErrorCode;
import java.math.BigInteger;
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
public class InvestorSubscriptionService {
  private static final BigInteger BASIS_POINTS = BigInteger.valueOf(10000);
  private static final BigInteger MAX_WON = BigInteger.TEN.pow(19).subtract(BigInteger.ONE);
  private final InvestorSubscriptionRepository repository;
  private final BrokerIdempotencyService idempotency;
  private final Clock clock;

  @Transactional
  public Applied apply(long actor, String key, UUID offering, Apply request) {
    return idempotency.execute(
        "mts:" + actor,
        "/offerings/" + offering + "/subscriptions",
        key,
        request,
        HttpStatus.CREATED,
        Applied.class,
        () -> accept(actor, offering, request));
  }

  private Applied accept(long actor, UUID offering, Apply request) {
    var investor =
        repository.lockInvestor(actor).orElseThrow(() -> new BusinessException(Failure.ACCOUNT));
    if (!repository.eligible(investor, request.accountId()))
      throw new BusinessException(Failure.ACCOUNT);
    if (repository.hasAcceptedSubscription(investor, offering))
      throw new BusinessException(Failure.ALREADY_SUBSCRIBED);
    var terms =
        repository.offering(offering).orElseThrow(() -> new BusinessException(Failure.PERIOD));
    var now = clock.instant();
    if (now.isBefore(terms.opens()) || !now.isBefore(terms.closes()))
      throw new BusinessException(Failure.PERIOD);
    if (!repository.acknowledged(
        request.acknowledgmentId(), request.accountId(), offering, terms.version()))
      throw new BusinessException(Failure.DISCLOSURE);
    var quantity = new BigInteger(request.quantity());
    if (quantity.compareTo(terms.limit()) > 0) throw new BusinessException(Failure.LIMIT);
    var margin =
        terms
            .price()
            .multiply(quantity)
            .multiply(BigInteger.valueOf(terms.marginBps()))
            .divide(BASIS_POINTS);
    if (margin.compareTo(MAX_WON) > 0 || !repository.reserve(request.accountId(), margin))
      throw new BusinessException(Failure.FUNDS);
    UUID id = repository.insert(offering, request, quantity, margin);
    return new Applied(id, "VALID", quantity.toString(), margin.toString());
  }

  @Transactional(readOnly = true)
  public Subscription find(long actor, UUID id) {
    return repository.find(actor, id).orElseThrow(() -> new BusinessException(Failure.MISSING));
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Page<Subscription> list(long actor, UUID offering, Status status, int page, int size) {
    return repository.list(actor, offering, status, page, size);
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Page<Extinguishment> extinguishments(long actor, UUID security, int page, int size) {
    return repository.extinguishments(actor, security, page, size);
  }

  @Getter
  @RequiredArgsConstructor
  private enum Failure implements ErrorCode {
    ACCOUNT(HttpStatus.FORBIDDEN, "COMMON-003", "본인의 청약 가능 계좌를 사용해 주세요."),
    MISSING(HttpStatus.NOT_FOUND, "COMMON-004", "청약 내역을 찾을 수 없습니다."),
    PERIOD(HttpStatus.CONFLICT, "OFFER-002", "청약 접수 기간이 아닙니다."),
    LIMIT(HttpStatus.UNPROCESSABLE_CONTENT, "OFFER-003", "투자자별 청약 한도를 초과했습니다."),
    DISCLOSURE(HttpStatus.UNPROCESSABLE_CONTENT, "OFFER-004", "최신 공모 설명서 확인이 필요합니다."),
    ALREADY_SUBSCRIBED(HttpStatus.CONFLICT, "OFFER-005", "이미 청약한 상품입니다."),
    FUNDS(HttpStatus.UNPROCESSABLE_CONTENT, "COMMON-007", "가용 예수금이 증거금에 미달합니다.");
    private final HttpStatus status;
    private final String code;
    private final String detail;
  }
}
