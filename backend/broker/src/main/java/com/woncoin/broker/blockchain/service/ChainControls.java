package com.woncoin.broker.blockchain.service;

import static com.woncoin.broker.blockchain.ChainRegistrationErrorCode.INVALID_ROLE;
import static com.woncoin.broker.blockchain.service.ControlChain.data;
import static com.woncoin.broker.blockchain.service.ControlFailure.CONFLICT;
import static com.woncoin.broker.blockchain.service.ControlFailure.INVALID_DISPATCH;
import static com.woncoin.broker.blockchain.service.ControlFailure.VERIFICATION_INVALID;
import static com.woncoin.broker.blockchain.service.ControlFailure.WALLET_MISSING;
import static com.woncoin.common.exception.CommonErrorCode.INTERNAL_ERROR;
import static com.woncoin.common.exception.CommonErrorCode.INVALID_INPUT;
import static com.woncoin.common.exception.CommonErrorCode.NOT_FOUND;

import com.woncoin.broker.blockchain.dto.DispatchRequest;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Call;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Phase;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Role;
import com.woncoin.broker.blockchain.repository.ChainControlRepository;
import com.woncoin.broker.blockchain.repository.ChainControlRepository.Action;
import com.woncoin.broker.blockchain.repository.ChainControlRepository.Work;
import com.woncoin.broker.blockchain.repository.DispatchRepository;
import com.woncoin.broker.blockchain.repository.SecurityControlsRepository;
import com.woncoin.broker.trading.repository.TradingActivationRepository;
import com.woncoin.common.exception.BusinessException;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Clock;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.web3j.abi.datatypes.Address;
import org.web3j.abi.datatypes.generated.Bytes32;
import org.web3j.abi.datatypes.generated.Uint16;
import org.web3j.abi.datatypes.generated.Uint256;
import org.web3j.abi.datatypes.generated.Uint8;
import org.web3j.utils.Numeric;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

@Service
@RequiredArgsConstructor
public class ChainControls {

  private static final SecureRandom RANDOM = new SecureRandom();
  private static final Set<String> TERMINAL =
      Set.of("CLOSING", "REDEEMING", "EXTINGUISHED", "CANCELLED");
  static final Set<String> OPERATIONS =
      Set.of(
          "IDENTITY_REGISTRATION",
          "TRANSFER_RESTRICTION",
          "TRADING_SUSPENSION",
          "TRADING_RESUMPTION");

  private final ChainControlRepository repository;
  private final SecurityControlsRepository registrations;
  private final TradingActivationRepository trading;
  private final DispatchRepository dispatch;
  private final ControlChain chain;
  private final SepoliaRpc rpc;
  private final ObjectMapper mapper;
  private final Clock clock;

  @Transactional
  public IdentityAccepted registerIdentity(
      UUID securityId, UUID accountId, UUID verificationRecordId) {
    requireIds(securityId, accountId, verificationRecordId);
    long chainId = rpc.chainId();
    var security = lockSecurity(securityId);
    if (TERMINAL.contains(security.lifecycleStatus())) {
      throw new BusinessException(CONFLICT);
    }
    var existing = repository.identity(securityId, accountId, chainId);
    UUID identity;
    UUID operation;
    if (existing.isPresent()) {
      var registration = existing.get();
      if (!registration.verification().equals(verificationRecordId)) {
        throw new BusinessException(CONFLICT);
      }
      identity = registration.id();
      operation =
          repository
              .operation(securityId, identity, "IDENTITY_REGISTRATION")
              .orElseThrow(() -> new BusinessException(INTERNAL_ERROR));
    } else {
      requireVerification(accountId, verificationRecordId);
      UUID binding =
          registrations
              .lockActiveBinding(accountId, chainId, clock.instant())
              .orElseThrow(() -> new BusinessException(WALLET_MISSING));
      identity =
          registrations
              .createIdentityRegistration(securityId, binding, verificationRecordId)
              .orElseThrow(() -> new BusinessException(CONFLICT));
      byte[] key = new byte[32];
      RANDOM.nextBytes(key);
      operation =
          registrations.createHeldOperation(
              securityId,
              chainId,
              identity,
              SecurityControlsRepository.OperationType.IDENTITY_REGISTRATION,
              "0x" + HexFormat.of().formatHex(key),
              RegistrationEncoding.sha256(
                  serialize(List.of(accountId, verificationRecordId))
                      .getBytes(StandardCharsets.UTF_8)));
    }
    var work = work(operation, true);
    if (!"ON_HOLD".equals(work.status())) {
      return new IdentityAccepted(work.id(), work.status(), work.hash());
    }
    String block = chain.block(null);
    var plan = identityPlan(work, accountId, block);
    repository.recordClaim(work.business(), plan.identity().address(), plan.identity().issuer());
    var accepted = enqueue(work, plan.call());
    return new IdentityAccepted(accepted.operationId(), accepted.status(), null);
  }

  @Transactional(readOnly = true)
  public Eligibility eligibility(UUID securityId, UUID accountId, String blockHash) {
    requireIds(securityId, accountId);
    if (blockHash != null && !blockHash.matches("0x[0-9a-fA-F]{64}")) {
      throw new BusinessException(INVALID_INPUT);
    }
    long id = rpc.chainId();
    String token = contract(securityId, id, "TOKEN");
    String registry = contract(securityId, id, "IDENTITY_REGISTRY");
    Address wallet = new Address(wallet(accountId, id));
    String block = chain.block(blockHash == null ? null : blockHash.toLowerCase(Locale.ROOT));
    return new Eligibility(
        chain.flag(registry, block, "isVerified", wallet),
        chain.flag(token, block, "isFrozen", wallet),
        chain.number(token, block, "getFrozenTokens", wallet).toString(),
        chain.flag(token, block, "paused"),
        block);
  }

  @Transactional
  public Accepted executeRestriction(UUID restrictionActionId) {
    requireIds(restrictionActionId);
    return executeAction(restrictionActionId, false);
  }

  @Transactional
  public Accepted executeTradingControl(UUID controlActionId) {
    requireIds(controlActionId);
    return executeAction(controlActionId, true);
  }

  void requireControlConfiguration(UUID security) {
    chain.requireControlConfiguration(security);
    long id = rpc.chainId();
    contract(security, id, "TOKEN");
    contract(security, id, "FINAL_REDEMPTION");
  }

  private Accepted executeAction(UUID id, boolean isTrading) {
    var action = action(id, isTrading);
    lockSecurity(action.security());
    var work = work(action.operation(), true);
    if (!"ON_HOLD".equals(work.status())) {
      return accepted(work);
    }
    var call = controlPlan(work, action, isTrading, chain.block(null));
    repository.updateAction(id, isTrading, "PROCESSING");
    return enqueue(work, call);
  }

  private Accepted enqueue(Work work, Call call) {
    var request =
        new DispatchRequest(
            work.security(), work.type(), work.business(), work.key(), List.of(call));
    repository.activate(work.id(), call.phase().name());
    dispatch.enqueue(work.id(), serialize(request));
    return new Accepted(work.id(), "PENDING");
  }

  private String serialize(Object value) {
    try {
      return mapper.writeValueAsString(value);
    } catch (JacksonException error) {
      throw new BusinessException(INTERNAL_ERROR);
    }
  }

  void verifyBeforeSigning(DispatchRequest request, Call call) {
    UUID id =
        repository
            .operation(request.securityId(), request.businessId(), request.operationType())
            .orElseThrow(() -> new BusinessException(INVALID_DISPATCH));
    var work = work(id, false);
    if (!work.key().equals(request.workKey())
        || !Role.OPERATOR.equals(call.role())
        || call.walletBindingId() != null) {
      throw new BusinessException(INVALID_DISPATCH);
    }
    String block = chain.block(null);
    Call expected;
    if ("IDENTITY_REGISTRATION".equals(work.type())) {
      UUID account = identityAccount(work);
      expected = identityPlan(work, account, block).call();
    } else {
      boolean isTrading = !"TRANSFER_RESTRICTION".equals(work.type());
      expected = controlPlan(work, action(work.business(), isTrading), isTrading, block);
    }
    if (!expected.equals(call)) {
      throw new BusinessException(INVALID_DISPATCH);
    }
  }

  private IdentityPlan identityPlan(Work work, UUID accountId, String block) {
    long id = rpc.chainId();
    if (TERMINAL.contains(
        trading
            .findSecurity(work.security())
            .orElseThrow(() -> new BusinessException(NOT_FOUND))
            .lifecycleStatus())) {
      throw new BusinessException(CONFLICT);
    }
    var registration =
        repository
            .identity(work.security(), accountId, id)
            .filter(row -> row.id().equals(work.business()))
            .orElseThrow(() -> new BusinessException(WALLET_MISSING));
    requireVerification(accountId, registration.verification());
    String registry = contract(work.security(), id, "IDENTITY_REGISTRY");
    if (!chain.flag(registry, block, "isAgent", new Address(chain.operator()))
        || chain.operator().equals(chain.address(registry, block, "owner"))) {
      throw new BusinessException(INVALID_ROLE);
    }
    var identity = chain.identity(registry, registration.wallet(), block);
    String current = chain.address(registry, block, "identity", new Address(registration.wallet()));
    if (!ControlChain.ZERO.equals(current)
        || (registration.address() != null && !registration.address().equals(identity.address()))) {
      throw new BusinessException(CONFLICT);
    }
    return new IdentityPlan(
        identity,
        new Call(
            Phase.REGISTER,
            Role.OPERATOR,
            null,
            registry,
            data(
                "registerIdentity",
                new Address(registration.wallet()),
                new Address(identity.address()),
                new Uint16(0))));
  }

  private Call controlPlan(Work work, Action action, boolean isTrading, String block) {
    long id = rpc.chainId();
    if (!work.security().equals(action.security())) {
      throw new BusinessException(CONFLICT);
    }
    String token = contract(work.security(), id, "TOKEN");
    String redemption = contract(work.security(), id, "FINAL_REDEMPTION");
    String target = chain.controls(work.security(), token, redemption, block);
    Bytes32 key = new Bytes32(Numeric.hexStringToByteArray(work.key()));
    var state =
        trading.findSecurity(work.security()).orElseThrow(() -> new BusinessException(NOT_FOUND));
    if (isTrading) {
      if (!"ISSUED".equals(state.lifecycleStatus())
          || !"SUSPENDED".equals(state.tradingStatus())
          || chain.flag(redemption, block, "transfersClosed")
          || chain.number(token, block, "totalSupply").signum() == 0) {
        throw new BusinessException(CONFLICT);
      }
      boolean isSuspended = chain.flag(target, block, "suspended");
      if (isSuspended != "RESUME".equals(action.type())
          || (isSuspended && !chain.flag(token, block, "paused"))) {
        throw new BusinessException(CONFLICT);
      }
      return switch (action.type()) {
        case "SUSPEND" ->
            new Call(
                Phase.SUSPEND_TRADING, Role.OPERATOR, null, target, data("suspendTrading", key));
        case "RESUME" ->
            new Call(Phase.RESUME_TRADING, Role.OPERATOR, null, target, data("resumeTrading", key));
        default -> throw new BusinessException(INVALID_INPUT);
      };
    }
    String wallet = wallet(action.account(), id);
    int mode =
        switch (action.type()) {
          case "FREEZE" -> 0;
          case "UNFREEZE" -> 1;
          case "FREEZE_PARTIAL" -> 2;
          case "UNFREEZE_PARTIAL" -> 3;
          default -> throw new BusinessException(INVALID_INPUT);
        };
    BigInteger amount = action.quantity() == null ? BigInteger.ZERO : action.quantity();
    if ((mode >= 2) != (amount.signum() > 0) || amount.signum() < 0 || amount.bitLength() > 256) {
      throw new BusinessException(INVALID_INPUT);
    }
    return new Call(
        Phase.RESTRICT,
        Role.OPERATOR,
        null,
        target,
        data("restrict", key, new Address(wallet), new Uint8(mode), new Uint256(amount)));
  }

  private void requireVerification(UUID account, UUID verification) {
    var owner =
        registrations
            .lockIdentityAccount(account)
            .orElseThrow(() -> new BusinessException(NOT_FOUND));
    if (!owner.eligible()
        || !registrations.hasValidIdentityVerification(
            verification, owner.investorId(), clock.instant())) {
      throw new BusinessException(VERIFICATION_INVALID);
    }
  }

  private TradingActivationRepository.SecurityState lockSecurity(UUID id) {
    return trading.lockSecurity(id).orElseThrow(() -> new BusinessException(NOT_FOUND));
  }

  private String contract(UUID security, long chainId, String type) {
    return repository
        .contract(security, chainId, type)
        .orElseThrow(() -> new BusinessException(NOT_FOUND));
  }

  private String wallet(UUID account, long chainId) {
    return repository
        .wallet(account, chainId)
        .orElseThrow(() -> new BusinessException(WALLET_MISSING));
  }

  private Action action(UUID id, boolean tradingAction) {
    return repository.action(id, tradingAction).orElseThrow(() -> new BusinessException(NOT_FOUND));
  }

  private Work work(UUID id, boolean lock) {
    return repository.work(id, lock).orElseThrow(() -> new BusinessException(NOT_FOUND));
  }

  private UUID identityAccount(Work work) {
    return repository
        .identityAccount(work.business())
        .orElseThrow(() -> new BusinessException(NOT_FOUND));
  }

  private Accepted accepted(Work work) {
    return new Accepted(work.id(), work.status());
  }

  private void requireIds(UUID... ids) {
    for (UUID id : ids) {
      if (id == null) {
        throw new BusinessException(INVALID_INPUT);
      }
    }
  }

  public record Accepted(UUID operationId, String status) {}

  public record IdentityAccepted(UUID operationId, String status, String txHash) {}

  public record Eligibility(
      boolean verified,
      boolean addressFrozen,
      String frozenQuantity,
      boolean paused,
      String blockHash) {}

  private record IdentityPlan(ControlChain.PreparedIdentity identity, Call call) {}
}
