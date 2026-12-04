package com.woncoin.broker.blockchain.service;

import static com.woncoin.broker.blockchain.repository.SecurityControlsRepository.OperationType.IDENTITY_REGISTRATION;
import static com.woncoin.broker.blockchain.repository.SecurityControlsRepository.OperationType.TRADING_RESUMPTION;
import static com.woncoin.broker.blockchain.repository.SecurityControlsRepository.OperationType.TRADING_SUSPENSION;
import static com.woncoin.broker.blockchain.repository.SecurityControlsRepository.OperationType.TRANSFER_RESTRICTION;
import static com.woncoin.common.exception.CommonErrorCode.INTERNAL_ERROR;
import static com.woncoin.common.exception.CommonErrorCode.INVALID_INPUT;
import static com.woncoin.common.exception.CommonErrorCode.NOT_FOUND;

import com.woncoin.broker.blockchain.dto.SecurityControls.Accepted;
import com.woncoin.broker.blockchain.dto.SecurityControls.Details;
import com.woncoin.broker.blockchain.dto.SecurityControls.IdentityRegistrationFilter;
import com.woncoin.broker.blockchain.dto.SecurityControls.IdentityRegistrationPage;
import com.woncoin.broker.blockchain.dto.SecurityControls.IdentityRequest;
import com.woncoin.broker.blockchain.dto.SecurityControls.RestrictionRequest;
import com.woncoin.broker.blockchain.dto.SecurityControls.TradingRequest;
import com.woncoin.broker.blockchain.repository.ChainControlRepository;
import com.woncoin.broker.blockchain.repository.SecurityControlsRepository;
import com.woncoin.broker.blockchain.repository.SecurityControlsRepository.OperationType;
import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.broker.securities.repository.SecurityRepository;
import com.woncoin.broker.trading.repository.TradingActivationRepository;
import com.woncoin.broker.trading.repository.TradingActivationRepository.SecurityState;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.ErrorCode;
import java.math.BigInteger;
import java.security.SecureRandom;
import java.time.Clock;
import java.util.HexFormat;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

@Service
@RequiredArgsConstructor
public class SecurityControlsService {

  private static final SecureRandom RANDOM = new SecureRandom();
  private static final Set<String> IDENTITY_CLOSED_STATES =
      Set.of("CLOSING", "REDEEMING", "EXTINGUISHED", "CANCELLED");

  private final BrokerStaffAccess staff;
  private final BrokerIdempotencyService idempotency;
  private final TradingActivationRepository trading;
  private final SecurityControlsRepository repository;
  private final SecurityRepository securities;
  private final ChainControls controls;
  private final ChainControlRepository chainControls;
  private final SepoliaRpc rpc;
  private final ObjectMapper mapper;
  private final Clock clock;

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public IdentityRegistrationPage listIdentityRegistrations(
      String actor, UUID securityId, IdentityRegistrationFilter filter) {
    staff.requireActiveStaff(actor);
    securities.findById(securityId).orElseThrow(() -> new BusinessException(NOT_FOUND));
    return repository.findIdentityRegistrations(securityId, filter);
  }

  @Transactional
  public Accepted registerIdentity(String actor, String key, UUID id, IdentityRequest request) {
    return accept(
        actor,
        key,
        id,
        "/identity-registrations",
        request,
        () -> {
          if (IDENTITY_CLOSED_STATES.contains(lockSecurity(id).lifecycleStatus())) {
            throw new BusinessException(Failure.CONFLICT);
          }
          var account =
              repository
                  .lockIdentityAccount(request.accountId())
                  .orElseThrow(() -> new BusinessException(NOT_FOUND));
          var now = clock.instant();
          if (!account.eligible()
              || !repository.hasValidIdentityVerification(
                  request.verificationRecordId(), account.investorId(), now)) {
            throw new BusinessException(Failure.INELIGIBLE);
          }
          long chainId = rpc.chainId();
          UUID binding =
              repository
                  .lockActiveBinding(request.accountId(), chainId, now)
                  .orElseThrow(() -> new BusinessException(Failure.BINDING_REQUIRED));
          UUID registration =
              repository
                  .createIdentityRegistration(id, binding, request.verificationRecordId())
                  .orElseThrow(() -> new BusinessException(Failure.CONFLICT));
          return hold(id, chainId, registration, IDENTITY_REGISTRATION, request);
        });
  }

  @Transactional
  public Accepted restrict(String actor, String key, UUID id, RestrictionRequest request) {
    return accept(
        actor,
        key,
        id,
        "/transfer-restrictions",
        request,
        () -> {
          String quantity = request.quantity();
          if (request.restrictionType().requiresQuantity() != (quantity != null)
              || (quantity != null && new BigInteger(quantity).bitLength() > 256)) {
            throw new BusinessException(INVALID_INPUT);
          }
          checkVersion(lockSecurity(id), request.expectedVersion());
          controls.requireControlConfiguration(id);
          UUID action = UUID.randomUUID();
          var operation = hold(id, rpc.chainId(), action, TRANSFER_RESTRICTION, request);
          chainControls.addRestriction(
              action,
              id,
              request.accountId(),
              operation.operationId(),
              request.restrictionType().name(),
              quantity == null ? null : new BigInteger(quantity),
              Long.parseLong(actor),
              request.reason());
          return accepted(controls.executeRestriction(action));
        });
  }

  @Transactional
  public Accepted suspend(String actor, String key, UUID id, TradingRequest request) {
    return accept(
        actor,
        key,
        id,
        "/trading-suspensions",
        request,
        () -> {
          requireTradingState(id, request.expectedVersion(), "OPEN");
          UUID actionId = UUID.randomUUID();
          var operation = hold(id, rpc.chainId(), actionId, TRADING_SUSPENSION, request);
          repository.createTradingAction(
              actionId,
              id,
              operation.operationId(),
              Long.parseLong(actor),
              request.reason(),
              "SUSPEND");
          trading.suspend(id);
          return operation;
        });
  }

  @Transactional
  public Accepted resume(String actor, String key, UUID id, TradingRequest request) {
    return accept(
        actor,
        key,
        id,
        "/trading-resumptions",
        request,
        () -> {
          requireTradingState(id, request.expectedVersion(), "SUSPENDED");
          controls.requireControlConfiguration(id);
          if (chainControls.hasActiveTradingAction(id)) {
            throw new BusinessException(Failure.CONFLICT);
          }
          UUID action = UUID.randomUUID();
          var operation = hold(id, rpc.chainId(), action, TRADING_RESUMPTION, request);
          repository.createTradingAction(
              action,
              id,
              operation.operationId(),
              Long.parseLong(actor),
              request.reason(),
              "RESUME");
          return accepted(controls.executeTradingControl(action));
        });
  }

  @Transactional(readOnly = true)
  public Details get(String actor, UUID id, UUID operationId) {
    staff.requireActiveStaff(actor);
    return repository
        .findOperation(id, operationId)
        .orElseThrow(() -> new BusinessException(NOT_FOUND));
  }

  private Accepted accepted(ChainControls.Accepted operation) {
    return new Accepted(operation.operationId(), operation.status());
  }

  private Accepted accept(
      String actor, String key, UUID id, String path, Object request, Supplier<Accepted> action) {
    staff.lockActiveStaff(actor);
    return idempotency.execute(
        actor,
        "/api/v1/securities/" + id + path,
        key,
        request,
        HttpStatus.ACCEPTED,
        Accepted.class,
        action);
  }

  private SecurityState lockSecurity(UUID id) {
    return trading.lockSecurity(id).orElseThrow(() -> new BusinessException(NOT_FOUND));
  }

  private void requireTradingState(UUID id, long expectedVersion, String tradingStatus) {
    SecurityState state = lockSecurity(id);
    checkVersion(state, expectedVersion);
    if (!"ISSUED".equals(state.lifecycleStatus()) || !tradingStatus.equals(state.tradingStatus())) {
      throw new BusinessException(Failure.CONFLICT);
    }
  }

  private void checkVersion(SecurityState security, long expectedVersion) {
    if (security.version() != expectedVersion) {
      throw new BusinessException(Failure.CONFLICT);
    }
  }

  private Accepted hold(
      UUID id, long chainId, UUID businessId, OperationType type, Object request) {
    byte[] workKey = new byte[32];
    RANDOM.nextBytes(workKey);
    try {
      UUID operationId =
          repository.createHeldOperation(
              id,
              chainId,
              businessId,
              type,
              "0x" + HexFormat.of().formatHex(workKey),
              RegistrationEncoding.sha256(mapper.writeValueAsBytes(request)));
      return new Accepted(operationId, "ON_HOLD");
    } catch (JacksonException exception) {
      throw new BusinessException(INTERNAL_ERROR, exception);
    }
  }

  @Getter
  @RequiredArgsConstructor
  private enum Failure implements ErrorCode {
    CONFLICT(HttpStatus.CONFLICT, "COMMON-005", "이미 요청했거나 종목 상태 또는 버전이 일치하지 않습니다."),
    BINDING_REQUIRED(HttpStatus.UNPROCESSABLE_CONTENT, "IDENTITY-001", "활성 데모 주소 매핑이 필요합니다."),
    INELIGIBLE(HttpStatus.UNPROCESSABLE_CONTENT, "IDENTITY-002", "활성 계좌와 유효한 본인확인 검증 기록이 필요합니다.");

    private final HttpStatus status;
    private final String code;
    private final String detail;
  }
}
