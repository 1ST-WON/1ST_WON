package com.woncoin.broker.account.service;

import com.woncoin.broker.account.repository.InvestorReadinessRepository;
import com.woncoin.broker.account.repository.InvestorReadinessRepository.OwnedAccount;
import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.subscription.repository.InvestorSubscriptionRepository;
import com.woncoin.broker.trading.service.TradeAmounts;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.exception.ErrorCode;
import com.woncoin.common.mts.AccountPin;
import com.woncoin.common.mts.InvestorReadiness.Account;
import com.woncoin.common.mts.InvestorReadiness.DisclosureAcknowledged;
import com.woncoin.common.mts.InvestorReadiness.DisclosureRequest;
import com.woncoin.common.mts.InvestorReadiness.OrderValidation;
import com.woncoin.common.mts.InvestorReadiness.OrderValidationRequest;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class InvestorReadinessService {

  private static final BigInteger MAX_QUANTITY =
      BigInteger.ONE.shiftLeft(256).subtract(BigInteger.ONE);
  private final InvestorReadinessRepository repository;
  private final InvestorSubscriptionRepository subscriptions;
  private final BrokerIdempotencyService idempotency;
  private final Clock clock;
  private final AccountPinService pins;
  private final Optional<DemoAccountActivation> demoActivation;

  @Transactional(readOnly = true)
  public Account account(long actor) {
    return repository.account(actor).orElseThrow(() -> new BusinessException(Failure.MISSING));
  }

  @Transactional
  public Account open(long actor, String key, AccountPin request) {
    var requestedAt = clock.instant();
    return idempotency.execute(
        "mts:" + actor,
        "/accounts",
        key,
        pins.fingerprint(actor, "/accounts", key, request),
        HttpStatus.ACCEPTED,
        Account.class,
        () -> {
          var investor = repository.lockOrCreateInvestor(actor);
          if ("SUSPENDED".equals(investor.status())) {
            throw new BusinessException(CommonErrorCode.ACCESS_DENIED);
          }
          return repository
              .account(actor)
              .orElseGet(() -> {
                var account = repository.open(investor.id());
                pins.recordForNewAccount(account.accountId(), request);
                demoActivation.ifPresent(
                    activation -> activation.schedule(account.accountId(), requestedAt));
                return account(actor);
              });
        });
  }

  @Transactional
  public DisclosureAcknowledged acknowledge(
      long actor, String key, UUID offeringId, DisclosureRequest request) {
    return idempotency.execute(
        "mts:" + actor,
        "/offerings/" + offeringId + "/disclosure-acknowledgments",
        key,
        request,
        HttpStatus.CREATED,
        DisclosureAcknowledged.class,
        () -> {
          var account = ownedAccount(actor, request.accountId());
          var now = clock.instant();
          var disclosure =
              repository
                  .disclosure(offeringId, now)
                  .orElseThrow(() -> new BusinessException(Failure.MISSING));
          if (request.disclosureVersion() != disclosure.version()) {
            throw new BusinessException(Failure.DISCLOSURE);
          }
          var reasons = new ArrayList<String>();
          if (!account.active() || !account.account().subscriptionEnabled()) {
            reasons.add("COMMON-007");
          }
          if (!disclosure.accepting()) {
            reasons.add("OFFER-002");
          }
          if (subscriptions
                  .activeQuantity(account.investorId(), offeringId)
                  .compareTo(disclosure.limit())
              >= 0) {
            reasons.add("OFFER-003");
          }
          UUID id =
              repository.acknowledge(request.accountId(), offeringId, disclosure.version(), now);
          return new DisclosureAcknowledged(id, reasons.isEmpty(), List.copyOf(reasons), now);
        });
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public OrderValidation validateOrder(long actor, OrderValidationRequest request) {
    var account = ownedAccount(actor, request.accountId());
    var terms =
        repository
            .tradingTerms(request.securityId())
            .orElseThrow(() -> new BusinessException(Failure.MISSING));
    var quantity = new BigInteger(request.quantity());
    if (quantity.compareTo(MAX_QUANTITY) > 0) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    BigDecimal gross = new BigDecimal(request.limitPrice()).multiply(new BigDecimal(quantity));
    BigDecimal fee = TradeAmounts.fee(gross, terms.feeBps());
    var reasons = new ArrayList<String>();
    if (!account.active() || !account.account().tradingEnabled()) {
      reasons.add("COMMON-007");
    }
    if (!terms.open()) {
      reasons.add("TRADE-004");
    }
    if ("BUY".equals(request.side())) {
      BigDecimal requiredCash = gross.add(fee);
      if (repository.availableCash(request.accountId()).compareTo(requiredCash) < 0) {
        reasons.add("TRADE-003");
      }
      return new OrderValidation(
          reasons.isEmpty(),
          fee.toPlainString(),
          requiredCash.toPlainString(),
          null,
          List.copyOf(reasons));
    }
    var availableQuantity = repository.availableQuantity(request.accountId(), request.securityId());
    if (availableQuantity.compareTo(quantity) < 0) {
      reasons.add("TRADE-002");
    }
    return new OrderValidation(
        reasons.isEmpty(),
        fee.toPlainString(),
        null,
        availableQuantity.toString(),
        List.copyOf(reasons));
  }

  private OwnedAccount ownedAccount(long actor, UUID accountId) {
    return repository
        .ownedAccount(actor, accountId)
        .orElseThrow(() -> new BusinessException(CommonErrorCode.ACCESS_DENIED));
  }

  @Getter
  @RequiredArgsConstructor
  private enum Failure implements ErrorCode {
    MISSING(HttpStatus.NOT_FOUND, "COMMON-004", "계좌 또는 공개 상품을 찾을 수 없습니다."),
    DISCLOSURE(HttpStatus.UNPROCESSABLE_CONTENT, "OFFER-004", "최신 투자설명서를 확인해 주세요.");

    private final HttpStatus status;
    private final String code;
    private final String detail;
  }
}
