package com.woncoin.broker.blockchain.service;

import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.BLOCK_NOT_FINALIZED;
import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.CHAIN_MISMATCH;
import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.RPC_UNAVAILABLE;
import static com.woncoin.broker.blockchain.ChainRegistrationErrorCode.INVALID_CONTRACT;
import static com.woncoin.broker.blockchain.ChainRegistrationErrorCode.INVALID_ROLE;
import static com.woncoin.broker.blockchain.ChainRegistrationErrorCode.NOT_CONFIGURED;
import static com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType.CLAIM_TOPICS_REGISTRY;
import static com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType.COMPLIANCE;
import static com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType.FINAL_REDEMPTION;
import static com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType.IDENTITY_REGISTRY;
import static com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType.IDENTITY_REGISTRY_STORAGE;
import static com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType.INITIAL_ISSUANCE;
import static com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType.TOKEN;
import static com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType.TRADE_SETTLEMENT;
import static com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType.TRUSTED_ISSUERS_REGISTRY;
import static com.woncoin.broker.blockchain.service.RegistrationEncoding.addressArgument;
import static com.woncoin.broker.blockchain.service.RegistrationEncoding.readAddress;
import static com.woncoin.broker.blockchain.service.RegistrationEncoding.readUint;

import com.woncoin.broker.blockchain.dto.ChainRegistration;
import com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType;
import com.woncoin.broker.blockchain.dto.ChainRegistration.Evidence;
import com.woncoin.broker.blockchain.dto.ChainRegistration.Role;
import com.woncoin.broker.blockchain.dto.ChainRegistration.VerifiedContract;
import com.woncoin.broker.blockchain.dto.ChainRegistration.Work;
import com.woncoin.broker.blockchain.service.SepoliaRpc.Block;
import com.woncoin.common.exception.BusinessException;
import java.math.BigInteger;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import org.web3j.crypto.Hash;
import tools.jackson.databind.JsonNode;

@Component
@RequiredArgsConstructor
class ChainRegistrationVerifier {

  private static final String SUITE_DEPLOYED =
      "0x057adae5fa3e9caa8a0d584edff60f61558d33f073412ec2d66d558b739e0a41";
  private static final String AGENT_ADDED =
      "0xf68e73cec97f2d70aa641fb26e87a4383686e2efacb648f2165aeb02ac562ec5";
  private static final String AGENT_REMOVED =
      "0xed9c8ad8d5a0a66898ea49d2956929c93ae2e8bd50281b2ed897c5d1a6737e0b";
  private static final String TREX_VERSION = "4.1.3";
  private static final List<ContractType> WORK_CONTRACTS =
      List.of(INITIAL_ISSUANCE, TRADE_SETTLEMENT, FINAL_REDEMPTION);
  private static final List<ContractType> FACTORY_EVENT_ORDER =
      List.of(
          IDENTITY_REGISTRY,
          IDENTITY_REGISTRY_STORAGE,
          TRUSTED_ISSUERS_REGISTRY,
          CLAIM_TOPICS_REGISTRY,
          COMPLIANCE);
  private static final BigInteger ABI_ARRAY_OFFSET = BigInteger.valueOf(32);
  private static final String ZERO_ADDRESS = "0x" + "0".repeat(40);

  private final SepoliaRpc rpc;
  private final Environment environment;

  boolean configured() {
    return configuration() != null;
  }

  Evidence verify(Work work) {
    var config = configuration();
    if (config == null) {
      throw new BusinessException(NOT_CONFIGURED);
    }

    rpc.confirmNetwork();
    Block finalized = rpc.block("eth_getBlockByNumber", "finalized");
    if (finalized == null) {
      throw new BusinessException(RPC_UNAVAILABLE);
    }
    if (work.chainId() != rpc.chainId()) {
      throw new BusinessException(CHAIN_MISMATCH);
    }

    var request = work.request();
    var addresses = new EnumMap<ContractType, String>(ContractType.class);
    addresses.put(TOKEN, request.tokenAddress());
    request
        .contractAddresses()
        .forEach((key, address) ->
            ContractType.fromKey(key).ifPresent(type -> addresses.put(type, address)));

    Receipt creation = receipt(request.creationTxHash(), finalized);
    requireRole(config.owner().equals(creation.from()));
    require(config.factory().equals(creation.to()));
    requireSuiteEvent(creation.logs(), config.factory(), request.factorySalt(), addresses);
    var proof = setupProofs(request.setupTxHashes(), creation, finalized, config, addresses);

    String block = blockTag(finalized.number());
    var state = new State(block);
    verifySuite(config, request.factorySalt(), addresses, state);
    verifyRoles(config, addresses, state, creation.number());
    var contracts = new ArrayList<VerifiedContract>();
    for (var entry : addresses.entrySet()) {
      ContractType type = entry.getKey();
      String deployedBy = proof.getOrDefault(type, request.creationTxHash());
      contracts.add(
          new VerifiedContract(
              type, entry.getValue(), state.codeHash(entry.getValue()), deployedBy));
    }
    requireCanonical(finalized.number(), finalized.hash());
    return new Evidence(
        finalized.hash(), TREX_VERSION, List.copyOf(contracts), roles(config, addresses));
  }

  private Map<ContractType, String> setupProofs(
      List<String> hashes,
      Receipt creation,
      Block finalized,
      Configuration config,
      Map<ContractType, String> addresses) {
    var proof = new EnumMap<ContractType, String>(ContractType.class);
    for (String hash : hashes) {
      Receipt setup = receipt(hash, finalized);
      requireRole(config.owner().equals(setup.from()));
      require(setup.number().compareTo(creation.number()) >= 0);
      if (!setup.contractAddress().isEmpty()) {
        var type =
            WORK_CONTRACTS.stream()
                .filter(item -> addresses.get(item).equals(setup.contractAddress()))
                .findFirst()
                .orElseThrow(() -> new BusinessException(INVALID_CONTRACT));
        require(proof.putIfAbsent(type, hash) == null);
      } else {
        require(addresses.containsValue(setup.to()));
      }
    }
    require(proof.keySet().containsAll(WORK_CONTRACTS));
    return proof;
  }

  private Receipt receipt(String hash, Block finalized) {
    JsonNode result = rpc.rpc("eth_getTransactionReceipt", hash);
    if (result.isNull()) {
      throw new BusinessException(BLOCK_NOT_FINALIZED);
    }
    BigInteger number = rpc.quantity(result.path("blockNumber"));
    String blockHash = hex(result.path("blockHash"));
    if (number.compareTo(finalized.number()) > 0) {
      throw new BusinessException(BLOCK_NOT_FINALIZED);
    }
    requireCanonical(number, blockHash);
    require(hash.equals(hex(result.path("transactionHash"))));
    require(BigInteger.ONE.equals(rpc.quantity(result.path("status"))));
    return new Receipt(
        number,
        hex(result.path("from")),
        hex(result.path("to")),
        hex(result.path("contractAddress")),
        result.path("logs"));
  }

  private void requireSuiteEvent(
      JsonNode logs, String factory, String salt, Map<ContractType, String> addresses) {
    require(logs.isArray());
    String tokenTopic = "0x" + addressArgument(addresses.get(TOKEN));
    String saltTopic = Hash.sha3String(salt);
    for (JsonNode log : logs) {
      var topics = log.path("topics");
      if (factory.equals(hex(log.path("address")))
          && topics.size() == 3
          && SUITE_DEPLOYED.equals(hex(topics.path(0)))
          && tokenTopic.equals(hex(topics.path(1)))
          && saltTopic.equals(hex(topics.path(2)))) {
        String data = hex(log.path("data"));
        require(data.length() == 2 + 64 * FACTORY_EVENT_ORDER.size());
        for (int index = 0; index < FACTORY_EVENT_ORDER.size(); index++) {
          require(addresses.get(FACTORY_EVENT_ORDER.get(index)).equals(readAddress(data, index)));
        }
        return;
      }
    }
    throw new BusinessException(INVALID_CONTRACT);
  }

  private void verifySuite(
      Configuration config, String salt, Map<ContractType, String> addresses, State state) {
    String token = addresses.get(TOKEN);
    String registry = addresses.get(IDENTITY_REGISTRY);
    String compliance = addresses.get(COMPLIANCE);
    state.codeHash(config.factory());
    require(
        token.equals(
            state.address(
                config.factory(), Abi.GET_TOKEN, RegistrationEncoding.stringArgument(salt))));
    String authority = state.address(config.factory(), Abi.AUTHORITY, "");
    state.codeHash(authority);
    String version = state.call(authority, Abi.VERSION, "");
    require(version.length() == 2 + 64 * 3);
    require(
        TREX_VERSION.equals(
            readUint(version, 0) + "." + readUint(version, 1) + "." + readUint(version, 2)));
    require(state.uint(token, Abi.DECIMALS, "").signum() == 0);
    require(state.uint(token, Abi.TOTAL_SUPPLY, "").signum() == 0);
    require(registry.equals(state.address(token, Abi.REGISTRY, "")));
    require(compliance.equals(state.address(token, Abi.COMPLIANCE, "")));
    require(
        addresses.get(IDENTITY_REGISTRY_STORAGE).equals(state.address(registry, Abi.STORAGE, "")));
    require(
        addresses.get(TRUSTED_ISSUERS_REGISTRY).equals(state.address(registry, Abi.ISSUERS, "")));
    require(addresses.get(CLAIM_TOPICS_REGISTRY).equals(state.address(registry, Abi.TOPICS, "")));
    require(token.equals(state.address(compliance, Abi.BOUND_TOKEN, "")));
    String modules = state.call(compliance, Abi.MODULES, "");
    require(ABI_ARRAY_OFFSET.equals(readUint(modules, 0)) && readUint(modules, 1).signum() == 0);
    String topics = state.call(addresses.get(CLAIM_TOPICS_REGISTRY), Abi.CLAIM_TOPICS, "");
    require(
        ABI_ARRAY_OFFSET.equals(readUint(topics, 0))
            && BigInteger.ONE.equals(readUint(topics, 1))
            && BigInteger.ONE.equals(readUint(topics, 2)));
    String issuers = state.call(addresses.get(TRUSTED_ISSUERS_REGISTRY), Abi.TRUSTED_ISSUERS, "");
    require(
        ABI_ARRAY_OFFSET.equals(readUint(issuers, 0))
            && BigInteger.ONE.equals(readUint(issuers, 1)));
    String claimIssuer = readAddress(issuers, 2);
    state.codeHash(claimIssuer);
    require(
        BigInteger.ONE.equals(
            state.uint(
                addresses.get(TRUSTED_ISSUERS_REGISTRY),
                Abi.ISSUER_TOPIC,
                addressArgument(claimIssuer) + RegistrationEncoding.uintArgument(1))));
    for (ContractType type : WORK_CONTRACTS) {
      require(token.equals(state.address(addresses.get(type), Abi.TOKEN, "")));
    }
  }

  private void verifyRoles(
      Configuration config, Map<ContractType, String> addresses, State state, BigInteger since) {
    String token = addresses.get(TOKEN);
    String registry = addresses.get(IDENTITY_REGISTRY);
    requireRole(config.owner().equals(state.address(token, Abi.OWNER, "")));
    requireRole(config.owner().equals(state.address(registry, Abi.OWNER, "")));
    requireRole(
        BigInteger.ONE.equals(
            state.uint(registry, Abi.IS_AGENT, addressArgument(config.operator()))));
    for (ContractType type : WORK_CONTRACTS) {
      requireRole(config.operator().equals(state.address(addresses.get(type), Abi.OPERATOR, "")));
    }
    var authorizedAgents = Set.of(addresses.get(INITIAL_ISSUANCE), addresses.get(FINAL_REDEMPTION));
    requireRole(authorizedAgents.equals(activeAgents(token, since, state.block)));
    for (String agent : authorizedAgents) {
      requireRole(BigInteger.ONE.equals(state.uint(token, Abi.IS_AGENT, addressArgument(agent))));
    }
    for (String forbidden :
        List.of(config.owner(), config.operator(), addresses.get(TRADE_SETTLEMENT))) {
      requireRole(state.uint(token, Abi.IS_AGENT, addressArgument(forbidden)).signum() == 0);
    }
  }

  private Set<String> activeAgents(String token, BigInteger since, String until) {
    JsonNode result =
        rpc.rpc(
            "eth_getLogs",
            Map.of(
                "address",
                token,
                "fromBlock",
                blockTag(since),
                "toBlock",
                until,
                "topics",
                List.of(List.of(AGENT_ADDED, AGENT_REMOVED))));
    if (!result.isArray()) {
      throw new BusinessException(RPC_UNAVAILABLE);
    }
    var events = new ArrayList<AgentEvent>();
    for (JsonNode log : result) {
      JsonNode topics = log.path("topics");
      String event = hex(topics.path(0));
      require(
          token.equals(hex(log.path("address")))
              && topics.size() == 2
              && (AGENT_ADDED.equals(event) || AGENT_REMOVED.equals(event))
              && !log.path("removed").asBoolean(false));
      events.add(
          new AgentEvent(
              rpc.quantity(log.path("blockNumber")),
              rpc.quantity(log.path("logIndex")),
              readAddress(hex(topics.path(1)), 0),
              AGENT_ADDED.equals(event)));
    }
    events.sort(Comparator.comparing(AgentEvent::block).thenComparing(AgentEvent::index));
    var active = new HashSet<String>();
    for (AgentEvent event : events) {
      if (event.added()) {
        active.add(event.address());
      } else {
        active.remove(event.address());
      }
    }
    return active;
  }

  private List<Role> roles(Configuration config, Map<ContractType, String> addresses) {
    return List.of(
        new Role(TOKEN, "OWNER", config.owner()),
        new Role(IDENTITY_REGISTRY, "OWNER", config.owner()),
        new Role(IDENTITY_REGISTRY, "REGISTRY_AGENT", config.operator()),
        new Role(TOKEN, "TOKEN_AGENT", addresses.get(INITIAL_ISSUANCE)),
        new Role(TOKEN, "TOKEN_AGENT", addresses.get(FINAL_REDEMPTION)),
        new Role(INITIAL_ISSUANCE, "OPERATOR", config.operator()),
        new Role(TRADE_SETTLEMENT, "OPERATOR", config.operator()),
        new Role(FINAL_REDEMPTION, "OPERATOR", config.operator()));
  }

  private void requireCanonical(BigInteger number, String hash) {
    Block canonical = rpc.block("eth_getBlockByNumber", blockTag(number));
    if (canonical == null || !canonical.number().equals(number) || !canonical.hash().equals(hash)) {
      throw new BusinessException(BLOCK_NOT_FINALIZED);
    }
  }

  private Configuration configuration() {
    String factory = configuredAddress("BLOCKCHAIN_TREX_FACTORY_ADDRESS");
    String owner = configuredAddress("BLOCKCHAIN_OWNER_ADDRESS");
    String operator = configuredAddress("BLOCKCHAIN_OPERATOR_ADDRESS");
    return factory == null || owner == null || operator == null || owner.equals(operator)
        ? null
        : new Configuration(factory, owner, operator);
  }

  private String configuredAddress(String key) {
    String value = environment.getProperty(key, "").toLowerCase(Locale.ROOT);
    return value.matches(ChainRegistration.ADDRESS) && !ZERO_ADDRESS.equals(value) ? value : null;
  }

  private static String hex(JsonNode node) {
    return node.stringValue("").toLowerCase(Locale.ROOT);
  }

  private static String blockTag(BigInteger number) {
    return "0x" + number.toString(16);
  }

  private static void require(boolean valid) {
    if (!valid) {
      throw new BusinessException(INVALID_CONTRACT);
    }
  }

  private static void requireRole(boolean valid) {
    if (!valid) {
      throw new BusinessException(INVALID_ROLE);
    }
  }

  private final class State {
    private final String block;
    private final Map<String, String> code = new HashMap<>();

    private State(String block) {
      this.block = block;
    }

    private String codeHash(String address) {
      return code.computeIfAbsent(
          address,
          key -> {
            require(!ZERO_ADDRESS.equals(key));
            String bytes = hex(rpc.rpc("eth_getCode", key, block));
            require(bytes.startsWith("0x") && bytes.length() > 2);
            try {
              return RegistrationEncoding.sha256(HexFormat.of().parseHex(bytes.substring(2)));
            } catch (IllegalArgumentException exception) {
              throw new BusinessException(INVALID_CONTRACT);
            }
          });
    }

    private String call(String address, Abi function, String argument) {
      return rpc.registrationCall(address, "0x" + function.selector + argument, block);
    }

    private String address(String contract, Abi function, String argument) {
      return readAddress(call(contract, function, argument), 0);
    }

    private BigInteger uint(String contract, Abi function, String argument) {
      return readUint(call(contract, function, argument), 0);
    }
  }

  private enum Abi {
    GET_TOKEN("c1733f68"),
    AUTHORITY("2d5f1187"),
    VERSION("fabec44a"),
    OWNER("8da5cb5b"),
    DECIMALS("313ce567"),
    TOTAL_SUPPLY("18160ddd"),
    IS_AGENT("1ffbb064"),
    TOKEN("fc0c546a"),
    OPERATOR("570ca735"),
    REGISTRY("134e18f4"),
    COMPLIANCE("6290865d"),
    STORAGE("f11abfd8"),
    ISSUERS("b4f3fcb7"),
    TOPICS("3b3e12f4"),
    CLAIM_TOPICS("df09d604"),
    MODULES("b2494df3"),
    BOUND_TOKEN("6a3edf28"),
    TRUSTED_ISSUERS("d9dd24c5"),
    ISSUER_TOPIC("34a89987");

    private final String selector;

    Abi(String selector) {
      this.selector = selector;
    }
  }

  private record Receipt(
      BigInteger number, String from, String to, String contractAddress, JsonNode logs) {}

  private record Configuration(String factory, String owner, String operator) {}

  private record AgentEvent(BigInteger block, BigInteger index, String address, boolean added) {}
}
