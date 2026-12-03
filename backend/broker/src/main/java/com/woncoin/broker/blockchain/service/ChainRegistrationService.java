package com.woncoin.broker.blockchain.service;

import static com.woncoin.broker.blockchain.ChainRegistrationErrorCode.ALREADY_REGISTERED;
import static com.woncoin.broker.blockchain.ChainRegistrationErrorCode.INVALID_SECURITY_STATE;
import static com.woncoin.broker.blockchain.ChainRegistrationErrorCode.NOT_FOUND;
import static com.woncoin.common.exception.CommonErrorCode.INTERNAL_ERROR;
import static com.woncoin.common.exception.CommonErrorCode.INVALID_INPUT;

import com.woncoin.broker.blockchain.dto.ChainRegistration.Accepted;
import com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType;
import com.woncoin.broker.blockchain.dto.ChainRegistration.Details;
import com.woncoin.broker.blockchain.dto.ChainRegistration.Request;
import com.woncoin.broker.blockchain.dto.ChainRegistration.VerificationAccepted;
import com.woncoin.broker.blockchain.repository.ChainRegistrationRepository;
import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.common.exception.BusinessException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.security.SecureRandom;
import java.util.Collections;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.Locale;
import java.util.TreeMap;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

@Service
@RequiredArgsConstructor
@Validated
public class ChainRegistrationService {

  private static final SecureRandom RANDOM = new SecureRandom();
  private static final String ZERO_ADDRESS = "0x" + "0".repeat(40);

  private final ChainRegistrationRepository repository;
  private final BrokerIdempotencyService idempotency;
  private final BrokerStaffAccess staff;
  private final SepoliaRpc rpc;
  private final ObjectMapper mapper;

  @Transactional
  public Accepted submit(String actor, String key, UUID securityId, Request input) {
    staff.requireActiveStaff(actor);
    Request request = normalize(input);
    return idempotency.execute(
        actor,
        "/api/v1/securities/" + securityId + "/chain-registrations",
        key,
        request,
        HttpStatus.ACCEPTED,
        Accepted.class,
        () -> {
          var accepted = persist(securityId, request);
          return new Accepted(accepted.registrationId(), accepted.operationId(), "PENDING");
        });
  }

  @Transactional
  public VerificationAccepted register(@NotNull UUID securityId, @NotNull @Valid Request input) {
    return persist(securityId, normalize(input));
  }

  private VerificationAccepted persist(UUID securityId, Request request) {
    String state =
        repository.lockSecurity(securityId).orElseThrow(() -> new BusinessException(NOT_FOUND));
    long chainId = rpc.chainId();
    repository.lockToken(chainId, request.tokenAddress());
    if (repository.hasRegistration(securityId, chainId, request.tokenAddress())) {
      throw new BusinessException(ALREADY_REGISTERED);
    }
    if (!"PREPARING".equals(state)) {
      throw new BusinessException(INVALID_SECURITY_STATE);
    }
    byte[] workKey = new byte[32];
    RANDOM.nextBytes(workKey);
    try {
      var work =
          repository.create(
              securityId,
              chainId,
              request,
              "0x" + HexFormat.of().formatHex(workKey),
              RegistrationEncoding.sha256(mapper.writeValueAsBytes(request)));
      return new VerificationAccepted(work.registrationId(), work.operationId(), "VALIDATE", null);
    } catch (JacksonException exception) {
      throw new BusinessException(INTERNAL_ERROR, exception);
    }
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Details get(String actor, UUID securityId) {
    staff.requireActiveStaff(actor);
    return repository.find(securityId).orElseThrow(() -> new BusinessException(NOT_FOUND));
  }

  private Request normalize(Request input) {
    var addresses = new TreeMap<String, String>();
    for (ContractType type : ContractType.values()) {
      if (type != ContractType.TOKEN) {
        String value = input.contractAddresses().get(type.key());
        if (value == null) {
          throw new BusinessException(INVALID_INPUT);
        }
        addresses.put(type.key(), value.toLowerCase(Locale.ROOT));
      }
    }
    String token = input.tokenAddress().toLowerCase(Locale.ROOT);
    var distinctAddresses = new HashSet<>(addresses.values());
    String creation = input.creationTxHash().toLowerCase(Locale.ROOT);
    var setup = input.setupTxHashes().stream().map(hash -> hash.toLowerCase(Locale.ROOT)).toList();
    var uniqueSetup = new HashSet<>(setup);
    if (input.contractAddresses().size() != addresses.size()
        || distinctAddresses.size() != addresses.size()
        || !distinctAddresses.add(token)
        || distinctAddresses.contains(ZERO_ADDRESS)
        || uniqueSetup.size() != setup.size()
        || uniqueSetup.contains(creation)) {
      throw new BusinessException(INVALID_INPUT);
    }
    return new Request(
        input.factorySalt(), token, Collections.unmodifiableMap(addresses), creation, setup);
  }
}
