package com.woncoin.broker.account.service;

import static com.woncoin.broker.account.service.InvestorSetupErrorCode.ACCOUNT_INACTIVE;
import static com.woncoin.broker.account.service.InvestorSetupErrorCode.BINDING_CONFLICT;
import static com.woncoin.broker.account.service.InvestorSetupErrorCode.NOT_FOUND;
import static com.woncoin.common.exception.CommonErrorCode.ACCESS_DENIED;
import static com.woncoin.common.exception.CommonErrorCode.INVALID_INPUT;

import com.woncoin.broker.account.dto.InvestorSetup.VerificationCreated;
import com.woncoin.broker.account.dto.InvestorSetup.VerificationRequest;
import com.woncoin.broker.account.dto.InvestorSetup.WalletBindingAccepted;
import com.woncoin.broker.account.dto.InvestorSetup.WalletBindingRequest;
import com.woncoin.broker.account.repository.InvestorSetupRepository;
import com.woncoin.broker.blockchain.service.InvestorDemoWallet;
import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.common.exception.BusinessException;
import java.time.Clock;
import java.util.Arrays;
import java.util.Locale;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class InvestorSetupService {

  private final BrokerStaffAccess staff;
  private final BrokerIdempotencyService idempotency;
  private final InvestorSetupRepository repository;
  private final InvestorDemoWallet demoWallet;
  private final Environment environment;
  private final Clock clock;

  @Transactional
  public VerificationCreated verify(
      String actor, String key, UUID investorId, VerificationRequest request) {
    staff.requireActiveStaff(actor);
    return idempotency.execute(
        actor,
        "/api/v1/investors/" + investorId + "/verifications",
        key,
        request,
        HttpStatus.CREATED,
        VerificationCreated.class,
        () -> {
          var now = clock.instant();
          if (request.expiresAt() != null && !request.expiresAt().isAfter(now)) {
            throw new BusinessException(INVALID_INPUT);
          }
          return repository
              .createVerification(investorId, Long.parseLong(actor), request, now)
              .orElseThrow(() -> new BusinessException(NOT_FOUND));
        });
  }

  @Transactional
  public WalletBindingAccepted bindWallet(
      String actor, String key, UUID accountId, WalletBindingRequest input) {
    staff.requireActiveStaff(actor);
    if (Arrays.stream(environment.getProperty("BROKER_WALLET_BINDING_OPERATOR_IDS", "").split(","))
        .map(String::strip)
        .noneMatch(actor::equals)) {
      throw new BusinessException(ACCESS_DENIED);
    }
    var request =
        new WalletBindingRequest(input.chainId(), input.walletAddress().toLowerCase(Locale.ROOT));
    return idempotency.execute(
        actor,
        "/api/v1/accounts/" + accountId + "/wallet-bindings",
        key,
        request,
        HttpStatus.ACCEPTED,
        WalletBindingAccepted.class,
        () -> {
          String status =
              repository.lockAccount(accountId).orElseThrow(() -> new BusinessException(NOT_FOUND));
          if (!"ACTIVE".equals(status)) {
            throw new BusinessException(ACCOUNT_INACTIVE);
          }
          demoWallet.verify(accountId, request.chainId(), request.walletAddress());
          return repository
              .createBinding(accountId, request, clock.instant())
              .orElseThrow(() -> new BusinessException(BINDING_CONFLICT));
        });
  }
}
