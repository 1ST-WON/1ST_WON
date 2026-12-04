package com.woncoin.broker.blockchain.service;

import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.RPC_UNAVAILABLE;
import static com.woncoin.broker.blockchain.ChainRegistrationErrorCode.INVALID_CONTRACT;
import static com.woncoin.common.exception.CommonErrorCode.INTERNAL_ERROR;
import static com.woncoin.common.exception.CommonErrorCode.NOT_FOUND;

import com.woncoin.broker.blockchain.dto.DispatchRequest;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Call;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Phase;
import com.woncoin.broker.blockchain.repository.ChainControlRepository;
import com.woncoin.broker.blockchain.repository.ChainControlRepository.Work;
import com.woncoin.broker.blockchain.repository.DispatchRepository;
import com.woncoin.broker.trading.repository.TradingActivationRepository;
import com.woncoin.common.exception.BusinessException;
import java.math.BigInteger;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.web3j.abi.datatypes.Address;
import org.web3j.crypto.Hash;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Service
@RequiredArgsConstructor
class ControlReconciliation {

  private final ChainControlRepository repository;
  private final DispatchRepository dispatch;
  private final TradingActivationRepository trading;
  private final ControlChain chain;
  private final SepoliaRpc rpc;
  private final ObjectMapper mapper;

  @Transactional
  public void settle(UUID operation) {
    var current =
        repository.work(operation, false).orElseThrow(() -> new BusinessException(NOT_FOUND));
    trading
        .lockSecurity(current.security())
        .orElseThrow(() -> new BusinessException(INTERNAL_ERROR));
    var work =
        repository.work(operation, true).orElseThrow(() -> new BusinessException(INTERNAL_ERROR));
    boolean failed = "FAILED".equals(work.status());
    if (!failed && !"RECONCILING".equals(work.status())) {
      return;
    }
    boolean identity = "IDENTITY_REGISTRATION".equals(work.type());
    boolean restriction = "TRANSFER_RESTRICTION".equals(work.type());
    if (failed) {
      if (identity) {
        repository.finishIdentity(work.business(), null, false, true);
      } else {
        repository.updateAction(work.business(), !restriction, "FAILED");
      }
      repository.finish(work.id(), true);
      return;
    }
    Call call = readCall(work);
    checkReceipt(work, call);
    if (identity) {
      Address wallet = new Address(calldataAddress(call, 0));
      boolean verified = chain.flag(call.target(), work.block(), "isVerified", wallet);
      if (!calldataAddress(call, 1)
              .equals(chain.address(call.target(), work.block(), "identity", wallet))
          || chain.number(call.target(), work.block(), "investorCountry", wallet).signum() != 0) {
        throw new BusinessException(INVALID_CONTRACT);
      }
      repository.finishIdentity(work.business(), work.block(), verified, false);
    } else {
      if (!restriction) {
        boolean suspended = "TRADING_SUSPENSION".equals(work.type());
        String token = chain.address(call.target(), work.block(), "token");
        if (chain.flag(token, work.block(), "paused") != suspended
            || chain.flag(call.target(), work.block(), "suspended") != suspended) {
          throw new BusinessException(INVALID_CONTRACT);
        }
        if (!suspended) {
          trading.resume(work.security());
        }
      }
      repository.updateAction(work.business(), !restriction, "COMPLETED");
    }
    repository.finish(work.id(), false);
  }

  private Call readCall(Work work) {
    String payload =
        dispatch.payload(work.id()).orElseThrow(() -> new BusinessException(INTERNAL_ERROR));
    DispatchRequest request;
    try {
      request = mapper.readValue(payload, DispatchRequest.class);
    } catch (JacksonException error) {
      throw new BusinessException(INTERNAL_ERROR);
    }
    if (request == null || request.calls() == null || request.calls().size() != 1) {
      throw new BusinessException(INTERNAL_ERROR);
    }
    Call call = request.calls().getFirst();
    Phase phase =
        switch (work.type()) {
          case "IDENTITY_REGISTRATION" -> Phase.REGISTER;
          case "TRANSFER_RESTRICTION" -> Phase.RESTRICT;
          case "TRADING_SUSPENSION" -> Phase.SUSPEND_TRADING;
          case "TRADING_RESUMPTION" -> Phase.RESUME_TRADING;
          default -> throw new BusinessException(INTERNAL_ERROR);
        };
    int words =
        switch (phase) {
          case REGISTER -> 3;
          case RESTRICT -> 4;
          default -> 1;
        };
    if (call == null
        || call.phase() != phase
        || call.target() == null
        || !call.target().matches("0x[0-9a-f]{40}")
        || call.data() == null
        || !call.data().matches("0x[0-9a-f]{" + (8 + 64 * words) + "}")) {
      throw new BusinessException(INTERNAL_ERROR);
    }
    return call;
  }

  private void checkReceipt(Work work, Call call) {
    if (work.hash() == null || work.block() == null) {
      throw new BusinessException(INTERNAL_ERROR);
    }
    rpc.finalizedBlockNumber(work.block());
    var receipt = rpc.rpc("eth_getTransactionReceipt", work.hash());
    if (!work.hash().equalsIgnoreCase(receipt.path("transactionHash").stringValue(""))
        || !work.block().equalsIgnoreCase(receipt.path("blockHash").stringValue(""))
        || !call.target().equalsIgnoreCase(receipt.path("to").stringValue(""))
        || !rpc.quantity(receipt.path("status")).equals(BigInteger.ONE)) {
      throw new BusinessException(RPC_UNAVAILABLE);
    }
    for (JsonNode event : receipt.path("logs")) {
      if (call.target().equalsIgnoreCase(event.path("address").stringValue(""))
          && matchingEvent(work, call, event)) {
        BigInteger index = rpc.quantity(event.path("logIndex"));
        if (index.bitLength() > Integer.SIZE - 1) {
          throw new BusinessException(RPC_UNAVAILABLE);
        }
        repository.recordEvent(
            work.id(),
            work.hash(),
            index.intValueExact(),
            call.target(),
            event.path("topics").path(0).stringValue(""),
            mapper.writeValueAsString(
                Map.of("topics", event.path("topics"), "data", event.path("data"))));
        return;
      }
    }
    throw new BusinessException(INVALID_CONTRACT);
  }

  private boolean matchingEvent(Work work, Call call, JsonNode event) {
    var topics = event.path("topics");
    String body = event.path("data").stringValue("");
    return switch (call.phase()) {
      case REGISTER ->
          topics.size() == 3
              && topic(topics, 0, Hash.sha3String("IdentityRegistered(address,address)"))
              && topic(topics, 1, "0x" + word(call, 0))
              && topic(topics, 2, "0x" + word(call, 1))
              && "0x".equals(body);
      case RESTRICT ->
          topics.size() == 3
              && topic(topics, 0, Hash.sha3String("Restricted(bytes32,address,uint8,uint256)"))
              && topic(topics, 1, work.key())
              && topic(topics, 2, "0x" + word(call, 1))
              && body.equalsIgnoreCase("0x" + word(call, 2) + word(call, 3));
      case SUSPEND_TRADING, RESUME_TRADING ->
          topics.size() == 2
              && topic(topics, 0, Hash.sha3String("TradingChanged(bytes32,bool)"))
              && topic(topics, 1, work.key())
              && body.equalsIgnoreCase(
                  "0x"
                      + RegistrationEncoding.uintArgument(
                          call.phase() == DispatchRequest.Phase.SUSPEND_TRADING ? 1 : 0));
      default -> false;
    };
  }

  private boolean topic(JsonNode topics, int index, String expected) {
    return expected.equalsIgnoreCase(topics.path(index).stringValue(""));
  }

  private String calldataAddress(Call call, int index) {
    return RegistrationEncoding.readAddress("0x" + word(call, index), 0);
  }

  private String word(Call call, int index) {
    int offset = 10 + 64 * index;
    return call.data().substring(offset, offset + 64);
  }
}
