package com.woncoin.broker.account.service;

import com.woncoin.broker.account.repository.AccountPinRepository;
import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.exception.ErrorCode;
import com.woncoin.common.mts.AccountPin;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.Clock;
import java.time.Duration;
import java.util.HexFormat;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AccountPinService {

  private static final int MAX_FAILURES = 5;
  private static final Duration LOCK_DURATION = Duration.ofMinutes(15);

  private final AccountPinRepository repository;
  private final BrokerIdempotencyService idempotency;
  private final PasswordEncoder encoder;
  private final SecretKey jwtSecretKey;
  private final Clock clock;

  @Transactional(propagation = Propagation.MANDATORY)
  public void recordForNewAccount(UUID accountId, AccountPin request) {
    repository.insert(accountId, encoder.encode(credential(accountId, request)));
  }

  String fingerprint(long actor, String route, String key, AccountPin request) {
    return digest("account-pin-idempotency", actor + ":" + route + ":" + key, request.accountPin());
  }

  @Transactional
  public void register(long actor, UUID id, String key, AccountPin request) {
    requireAccount(actor, id);
    String route = "/accounts/" + id + "/pin-registrations";
    idempotency.execute(
        "mts:" + actor,
        route,
        key,
        fingerprint(actor, route, key, request),
        HttpStatus.NO_CONTENT,
        Boolean.class,
        () -> {
          if (repository.find(id).isPresent())
            throw new BusinessException(Failure.ALREADY_REGISTERED);
          recordForNewAccount(id, request);
          return true;
        });
  }

  @Transactional(propagation = Propagation.REQUIRES_NEW, noRollbackFor = BusinessException.class)
  public void verify(long actor, UUID id, AccountPin request) {
    requireAccount(actor, id);
    var state =
        repository.find(id).orElseThrow(() -> new BusinessException(Failure.NOT_REGISTERED));
    var now = clock.instant();
    if (state.lockedUntil() != null && now.isBefore(state.lockedUntil().toInstant())) {
      throw new BusinessException(Failure.LOCKED);
    }
    if (encoder.matches(credential(id, request), state.hash())) {
      if (state.failures() != 0) repository.attempts(id, 0, null);
      return;
    }
    int failures = state.lockedUntil() == null ? state.failures() + 1 : 1;
    boolean locked = failures == MAX_FAILURES;
    repository.attempts(id, failures, locked ? now.plus(LOCK_DURATION) : null);
    throw new BusinessException(locked ? Failure.LOCKED : Failure.INVALID);
  }

  private void requireAccount(long actor, UUID id) {
    var state =
        repository
            .lockAccount(actor, id)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    if (!state.investorEligible()
        || !("ACTIVE".equals(state.status()) || "PENDING".equals(state.status()))) {
      throw new BusinessException(CommonErrorCode.ACCESS_DENIED);
    }
  }

  private String credential(UUID id, AccountPin request) {
    return digest("account-pin-credential", id.toString(), request.accountPin());
  }

  private String digest(String purpose, String context, String pin) {
    try {
      var mac = Mac.getInstance("HmacSHA256");
      mac.init(new SecretKeySpec(jwtSecretKey.getEncoded(), "HmacSHA256"));
      mac.update(purpose.getBytes(StandardCharsets.UTF_8));
      mac.update((byte) 0);
      mac.update(context.getBytes(StandardCharsets.UTF_8));
      mac.update((byte) 0);
      return HexFormat.of().formatHex(mac.doFinal(pin.getBytes(StandardCharsets.US_ASCII)));
    } catch (GeneralSecurityException error) {
      throw new BusinessException(CommonErrorCode.INTERNAL_ERROR, error);
    }
  }

  @Getter
  @RequiredArgsConstructor
  public enum Failure implements ErrorCode {
    NOT_REGISTERED(HttpStatus.CONFLICT, "PIN-001", "계좌 비밀번호를 먼저 등록해 주세요."),
    ALREADY_REGISTERED(HttpStatus.CONFLICT, "PIN-002", "계좌 비밀번호가 이미 등록되어 있습니다."),
    INVALID(HttpStatus.UNPROCESSABLE_CONTENT, "PIN-003", "계좌 비밀번호가 올바르지 않습니다."),
    LOCKED(HttpStatus.TOO_MANY_REQUESTS, "PIN-004", "실패 횟수를 초과했습니다. 잠시 후 다시 시도해 주세요.");

    private final HttpStatus status;
    private final String code;
    private final String detail;
  }
}
