package com.woncoin.broker.blockchain.service;

import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.RPC_UNAVAILABLE;
import static com.woncoin.broker.blockchain.ChainRegistrationErrorCode.INVALID_CONTRACT;
import static com.woncoin.broker.blockchain.ChainRegistrationErrorCode.INVALID_ROLE;
import static com.woncoin.common.exception.CommonErrorCode.SERVICE_UNAVAILABLE;

import com.woncoin.common.exception.BusinessException;
import java.math.BigInteger;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import org.web3j.abi.FunctionEncoder;
import org.web3j.abi.FunctionReturnDecoder;
import org.web3j.abi.TypeReference;
import org.web3j.abi.datatypes.Address;
import org.web3j.abi.datatypes.DynamicBytes;
import org.web3j.abi.datatypes.Function;
import org.web3j.abi.datatypes.Type;
import org.web3j.abi.datatypes.Utf8String;
import org.web3j.abi.datatypes.generated.Bytes32;
import org.web3j.abi.datatypes.generated.Uint256;
import org.web3j.crypto.Hash;
import org.web3j.utils.Numeric;

@Component
@RequiredArgsConstructor
class ControlChain {

  static final String ZERO = "0x" + "0".repeat(40);
  private static final BigInteger IDENTITY_TOPIC = BigInteger.ONE;

  private final SepoliaRpc rpc;
  private final Environment environment;

  String block(String requested) {
    if (requested != null) {
      rpc.finalizedBlockNumber(requested);
      return requested;
    }
    rpc.confirmNetwork();
    var latest = rpc.block("eth_getBlockByNumber", "finalized");
    if (latest == null) {
      throw new BusinessException(RPC_UNAVAILABLE);
    }
    return latest.hash();
  }

  String operator() {
    return configuredAddress("BLOCKCHAIN_OPERATOR_ADDRESS");
  }

  String controls(UUID security, String token, String redemption, String block) {
    String prefix = controlPrefix(security);
    String target = configuredAddress(prefix + "_ADDRESS");
    String expectedHash =
        environment.getProperty(prefix + "_CODE_HASH", "").toLowerCase(Locale.ROOT);
    if (!expectedHash.matches("0x[0-9a-f]{64}")) {
      throw new BusinessException(SERVICE_UNAVAILABLE);
    }
    String code = rpc.rpc("eth_getCode", target, selector(block)).stringValue("");
    if (!code.matches("0x([0-9a-fA-F]{2})+")
        || !expectedHash.equals(RegistrationEncoding.sha256(Numeric.hexStringToByteArray(code)))
        || !token.equals(address(target, block, "token"))
        || !redemption.equals(address(target, block, "redemption"))) {
      throw new BusinessException(INVALID_CONTRACT);
    }
    if (!operator().equals(address(target, block, "operator"))
        || !flag(token, block, "isAgent", new Address(target))
        || flag(token, block, "isAgent", new Address(operator()))
        || operator().equals(address(token, block, "owner"))) {
      throw new BusinessException(INVALID_ROLE);
    }
    return target;
  }

  void requireControlConfiguration(UUID security) {
    String prefix = controlPrefix(security);
    configuredAddress(prefix + "_ADDRESS");
    if (!environment.getProperty(prefix + "_CODE_HASH", "").matches("0x[0-9a-fA-F]{64}")) {
      throw new BusinessException(SERVICE_UNAVAILABLE);
    }
  }

  private String controlPrefix(UUID security) {
    return "BLOCKCHAIN_TRADING_CONTROLS_"
        + security.toString().replace('-', '_').toUpperCase(Locale.ROOT);
  }

  PreparedIdentity identity(String registry, String wallet, String block) {
    String factory = configuredAddress("BLOCKCHAIN_TREX_FACTORY_ADDRESS");
    String idFactory = address(factory, block, "getIdFactory");
    String identity = address(idFactory, block, "getIdentity", new Address(wallet));
    if (ZERO.equals(identity)) {
      throw new BusinessException(ControlFailure.CLAIM_MISSING);
    }
    String issuers = address(registry, block, "issuersRegistry");
    String trusted =
        view(issuers, block, data("getTrustedIssuersForClaimTopic", new Uint256(IDENTITY_TOPIC)));
    if (trusted.length() != 194
        || !RegistrationEncoding.readUint(trusted, 0).equals(BigInteger.valueOf(32))
        || !RegistrationEncoding.readUint(trusted, 1).equals(BigInteger.ONE)) {
      throw new BusinessException(ControlFailure.CLAIM_MISSING);
    }
    String issuer = RegistrationEncoding.readAddress(trusted, 2);
    byte[] id =
        Hash.sha3(
            Numeric.hexStringToByteArray(
                RegistrationEncoding.addressArgument(issuer)
                    + RegistrationEncoding.uintArgument(1)));
    byte[] signature = claim(identity, issuer, id, block);
    if (!flag(
        issuer,
        block,
        "isClaimValid",
        new Address(identity),
        new Uint256(IDENTITY_TOPIC),
        new DynamicBytes(signature),
        new DynamicBytes(new byte[0]))) {
      throw new BusinessException(ControlFailure.CLAIM_MISSING);
    }
    return new PreparedIdentity(identity, issuer);
  }

  private byte[] claim(String identity, String issuer, byte[] id, String block) {
    String result = view(identity, block, data("getClaim", new Bytes32(id)));
    var definition =
        new Function(
            "getClaim",
            List.of(),
            List.of(
                new TypeReference<Uint256>() {},
                new TypeReference<Uint256>() {},
                new TypeReference<Address>() {},
                new TypeReference<DynamicBytes>() {},
                new TypeReference<DynamicBytes>() {},
                new TypeReference<Utf8String>() {}));
    try {
      var values = FunctionReturnDecoder.decode(result, definition.getOutputParameters());
      if (values.size() == 6
          && IDENTITY_TOPIC.equals(values.get(0).getValue())
          && BigInteger.ONE.equals(values.get(1).getValue())
          && issuer.equalsIgnoreCase(values.get(2).getValue().toString())
          && ((byte[]) values.get(4).getValue()).length == 0
          && "".equals(values.get(5).getValue())) {
        return (byte[]) values.get(3).getValue();
      }
    } catch (RuntimeException invalidReturnData) {
      throw new BusinessException(ControlFailure.CLAIM_MISSING, invalidReturnData);
    }
    throw new BusinessException(ControlFailure.CLAIM_MISSING);
  }

  boolean flag(String target, String block, String method, Type... arguments) {
    BigInteger value = number(target, block, method, arguments);
    if (value.bitLength() > 1) {
      throw new BusinessException(INVALID_CONTRACT);
    }
    return value.signum() == 1;
  }

  BigInteger number(String target, String block, String method, Type... arguments) {
    return RegistrationEncoding.readUint(word(target, block, method, arguments), 0);
  }

  String address(String target, String block, String method, Type... arguments) {
    return RegistrationEncoding.readAddress(word(target, block, method, arguments), 0);
  }

  private String word(String target, String block, String method, Type... arguments) {
    String response = view(target, block, data(method, arguments));
    if (response.length() != 66) {
      throw new BusinessException(INVALID_CONTRACT);
    }
    return response;
  }

  private String view(String target, String block, String data) {
    return rpc.rpc("eth_call", Map.of("to", target, "data", data), selector(block))
        .stringValue("")
        .toLowerCase(Locale.ROOT);
  }

  private Map<String, Object> selector(String block) {
    return Map.of("blockHash", block, "requireCanonical", true);
  }

  private String configuredAddress(String property) {
    String value = environment.getProperty(property, "").toLowerCase(Locale.ROOT);
    if (!value.matches("0x[0-9a-f]{40}") || ZERO.equals(value)) {
      throw new BusinessException(SERVICE_UNAVAILABLE);
    }
    return value;
  }

  static String data(String method, Type... arguments) {
    return FunctionEncoder.encode(new Function(method, List.of(arguments), List.of()));
  }

  record PreparedIdentity(String address, String issuer) {}
}
