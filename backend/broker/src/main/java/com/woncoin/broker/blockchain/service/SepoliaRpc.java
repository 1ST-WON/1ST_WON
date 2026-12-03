package com.woncoin.broker.blockchain.service;

import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.BLOCK_NOT_FINALIZED;
import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.CHAIN_MISMATCH;
import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.OPERATOR_UNCONFIGURED;
import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.RPC_UNAVAILABLE;
import static com.woncoin.broker.blockchain.ChainRegistrationErrorCode.INVALID_CONTRACT;

import com.woncoin.broker.blockchain.dto.NetworkStatus;
import com.woncoin.broker.blockchain.dto.NetworkStatus.OperatorFeeStatus;
import com.woncoin.common.exception.BusinessException;
import java.io.IOException;
import java.math.BigInteger;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Component
class SepoliaRpc {

  private static final long SEPOLIA_CHAIN_ID = 11_155_111;
  private static final BigInteger MINIMUM_TRANSACTION_GAS = BigInteger.valueOf(21_000);
  private static final Duration RPC_TIMEOUT = Duration.ofSeconds(5);

  private final Environment environment;
  private final ObjectMapper mapper;
  private final HttpClient client;

  @Autowired
  SepoliaRpc(Environment environment, ObjectMapper mapper) {
    this(environment, mapper, HttpClient.newBuilder().connectTimeout(RPC_TIMEOUT).build());
  }

  SepoliaRpc(Environment environment, ObjectMapper mapper, HttpClient client) {
    this.environment = environment;
    this.mapper = mapper;
    this.client = client;
  }

  long chainId() {
    String expected = Long.toString(SEPOLIA_CHAIN_ID);
    if (expected.equals(environment.getProperty("BLOCKCHAIN_CHAIN_ID", expected))) {
      return SEPOLIA_CHAIN_ID;
    }
    throw new BusinessException(CHAIN_MISMATCH);
  }

  NetworkStatus networkStatus() {
    confirmNetwork();
    Block finalized = block("eth_getBlockByNumber", "finalized");
    Block latest = block("eth_getBlockByNumber", "latest");
    if (latest == null || finalized == null || latest.number().compareTo(finalized.number()) < 0) {
      throw new BusinessException(RPC_UNAVAILABLE);
    }
    String address = environment.getProperty("BLOCKCHAIN_OPERATOR_ADDRESS", "");
    if (!address.matches("0x[0-9a-fA-F]{40}") || address.matches("0x0{40}")) {
      throw new BusinessException(OPERATOR_UNCONFIGURED);
    }
    BigInteger balance =
        quantity(rpc("eth_getBalance", address.toLowerCase(Locale.ROOT), "pending"));
    BigInteger gasPrice = quantity(rpc("eth_gasPrice"));
    boolean funded =
        gasPrice.signum() > 0 && balance.compareTo(gasPrice.multiply(MINIMUM_TRANSACTION_GAS)) >= 0;
    return new NetworkStatus(
        Long.toString(SEPOLIA_CHAIN_ID),
        latest.number().toString(),
        finalized.number().toString(),
        funded,
        funded ? OperatorFeeStatus.SUFFICIENT : OperatorFeeStatus.INSUFFICIENT);
  }

  BigInteger finalizedBlockNumber(String hash) {
    confirmNetwork();
    Block finalized = block("eth_getBlockByNumber", "finalized");
    if (finalized == null) {
      throw new BusinessException(RPC_UNAVAILABLE);
    }
    Block requested = block("eth_getBlockByHash", hash);
    if (requested == null
        || requested.number().compareTo(finalized.number()) > 0
        || !requested.hash().equals(hash)) {
      throw new BusinessException(BLOCK_NOT_FINALIZED);
    }
    Block canonical = block("eth_getBlockByNumber", "0x" + requested.number().toString(16));
    if (!requested.equals(canonical)
        || (requested.number().equals(finalized.number()) && !requested.equals(finalized))) {
      throw new BusinessException(BLOCK_NOT_FINALIZED);
    }
    return requested.number();
  }

  BigInteger allowance(long chainId, String token, String owner, String spender, String blockHash) {
    if (chainId != chainId()) {
      throw new BusinessException(CHAIN_MISMATCH);
    }
    Object selector = "latest";
    if (blockHash == null) {
      confirmNetwork();
    } else {
      finalizedBlockNumber(blockHash);
      selector = Map.of("blockHash", blockHash, "requireCanonical", true);
    }
    String data = "0xdd62ed3e" + addressWord(owner) + addressWord(spender);
    JsonNode result =
        rpc(
            "eth_call",
            Map.of("to", "0x" + addressWord(token).substring(24), "data", data),
            selector);
    if (!result.stringValue("").matches("0x[0-9a-fA-F]{64}")) {
      throw new BusinessException(RPC_UNAVAILABLE);
    }
    return quantity(result);
  }

  private String addressWord(String address) {
    if (address == null || !address.matches("0x[0-9a-fA-F]{40}")) {
      throw new BusinessException(RPC_UNAVAILABLE);
    }
    return "0".repeat(24) + address.substring(2).toLowerCase(Locale.ROOT);
  }

  void confirmNetwork() {
    if (!BigInteger.valueOf(chainId()).equals(quantity(rpc("eth_chainId")))) {
      throw new BusinessException(CHAIN_MISMATCH);
    }
  }

  Block block(String method, String selector) {
    JsonNode result = rpc(method, selector, false);
    if (result.isNull()) {
      return null;
    }
    String hash = result.path("hash").stringValue("");
    if (!hash.matches("0x[0-9a-fA-F]{64}")) {
      throw new BusinessException(RPC_UNAVAILABLE);
    }
    return new Block(quantity(result.path("number")), hash.toLowerCase(Locale.ROOT));
  }

  BigInteger quantity(JsonNode node) {
    String hex = node.stringValue("");
    if (!hex.matches("0x[0-9a-fA-F]{1,64}")) {
      throw new BusinessException(RPC_UNAVAILABLE);
    }
    return new BigInteger(hex.substring(2), 16);
  }

  String registrationCall(String address, String calldata, String block) {
    return rpc(true, "eth_call", Map.of("to", address, "data", calldata), block).stringValue("");
  }

  JsonNode rpc(String method, Object... parameters) {
    return rpc(false, method, parameters);
  }

  private JsonNode rpc(boolean registrationCall, String method, Object... parameters) {
    try {
      URI endpoint = URI.create(environment.getProperty("BLOCKCHAIN_RPC_URL", ""));
      if (!"https".equalsIgnoreCase(endpoint.getScheme())
          || endpoint.getHost() == null
          || endpoint.getUserInfo() != null) {
        throw new BusinessException(RPC_UNAVAILABLE);
      }
      RpcRequest body = new RpcRequest("2.0", 1, method, List.of(parameters));
      HttpRequest request =
          HttpRequest.newBuilder(endpoint)
              .timeout(RPC_TIMEOUT)
              .header("Content-Type", "application/json")
              .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
              .build();
      HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
      if (response.statusCode() != 200) {
        throw new BusinessException(RPC_UNAVAILABLE);
      }
      JsonNode reply = mapper.readTree(response.body());
      if (reply != null
          && registrationCall
          && "2.0".equals(reply.path("jsonrpc").stringValue(""))
          && reply.path("id").intValue(-1) == body.id()
          && (reply.path("error").path("code").intValue(0) == 3
              || reply
                  .path("error")
                  .path("message")
                  .stringValue("")
                  .startsWith("execution reverted"))) {
        throw new BusinessException(INVALID_CONTRACT);
      }
      if (reply == null
          || !"2.0".equals(reply.path("jsonrpc").stringValue(""))
          || reply.path("id").intValue(-1) != body.id()
          || reply.has("error")
          || !reply.has("result")) {
        throw new BusinessException(RPC_UNAVAILABLE);
      }
      return reply.get("result");
    } catch (InterruptedException exception) {
      Thread.currentThread().interrupt();
      throw new BusinessException(RPC_UNAVAILABLE);
    } catch (IOException | JacksonException | IllegalArgumentException exception) {
      // RPC 예외에는 URL의 API 키가 들어갈 수 있다.
      throw new BusinessException(RPC_UNAVAILABLE);
    }
  }

  private record RpcRequest(String jsonrpc, int id, String method, List<Object> params) {}

  record Block(BigInteger number, String hash) {}
}
