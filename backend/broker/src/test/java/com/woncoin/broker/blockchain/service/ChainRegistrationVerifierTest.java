package com.woncoin.broker.blockchain.service;

import static com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType.CLAIM_TOPICS_REGISTRY;
import static com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType.COMPLIANCE;
import static com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType.FINAL_REDEMPTION;
import static com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType.IDENTITY_REGISTRY;
import static com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType.IDENTITY_REGISTRY_STORAGE;
import static com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType.INITIAL_ISSUANCE;
import static com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType.TRADE_SETTLEMENT;
import static com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType.TRUSTED_ISSUERS_REGISTRY;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;

import com.woncoin.broker.blockchain.BlockchainQueryErrorCode;
import com.woncoin.broker.blockchain.ChainRegistrationErrorCode;
import com.woncoin.broker.blockchain.dto.ChainRegistration.ContractType;
import com.woncoin.broker.blockchain.dto.ChainRegistration.Request;
import com.woncoin.broker.blockchain.dto.ChainRegistration.Work;
import com.woncoin.broker.blockchain.service.SepoliaRpc.Block;
import com.woncoin.common.exception.BusinessException;
import java.math.BigInteger;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import org.web3j.crypto.Hash;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;

class ChainRegistrationVerifierTest {

  private static final String BLOCK = "0x" + "a".repeat(64);
  private static final String FACTORY = "0x" + "f".repeat(40);
  private static final String OWNER = "0x" + "b".repeat(40);
  private static final String OPERATOR = "0x" + "c".repeat(40);
  private static final String AUTHORITY = "0x" + "d".repeat(40);
  private static final String CLAIM_ISSUER = "0x" + "e".repeat(40);
  private static final String SUITE_DEPLOYED =
      "0x057adae5fa3e9caa8a0d584edff60f61558d33f073412ec2d66d558b739e0a41";
  private static final String AGENT_ADDED =
      "0xf68e73cec97f2d70aa641fb26e87a4383686e2efacb648f2165aeb02ac562ec5";

  private final SepoliaRpc rpc = mock(SepoliaRpc.class);
  private final JsonMapper json = JsonMapper.builder().build();
  private final Map<String, String> calls = new HashMap<>();
  private final Map<String, JsonNode> receipts = new HashMap<>();
  private final Request request = ChainRegistrationIntegrationTest.request("9");
  private final Work work =
      new Work(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), 11_155_111L, null, request);
  private final ChainRegistrationVerifier verifier =
      new ChainRegistrationVerifier(
          rpc,
          new MockEnvironment()
              .withProperty("BLOCKCHAIN_TREX_FACTORY_ADDRESS", FACTORY)
              .withProperty("BLOCKCHAIN_OWNER_ADDRESS", OWNER)
              .withProperty("BLOCKCHAIN_OPERATOR_ADDRESS", OPERATOR));

  @BeforeEach
  void prepareRpc() {
    var block = new Block(BigInteger.valueOf(16), BLOCK);
    given(rpc.chainId()).willReturn(work.chainId());
    given(rpc.block("eth_getBlockByNumber", "finalized")).willReturn(block);
    given(rpc.block("eth_getBlockByNumber", "0x10")).willReturn(block);
    given(rpc.quantity(any(JsonNode.class)))
        .willAnswer(
            call -> new BigInteger(call.<JsonNode>getArgument(0).stringValue().substring(2), 16));

    String data =
        "0x"
            + String.join(
                "",
                List.of(
                        IDENTITY_REGISTRY,
                        IDENTITY_REGISTRY_STORAGE,
                        TRUSTED_ISSUERS_REGISTRY,
                        CLAIM_TOPICS_REGISTRY,
                        COMPLIANCE)
                    .stream()
                    .map(type -> addressWord(address(type)))
                    .toList());
    var event =
        Map.of(
            "address",
            FACTORY,
            "topics",
            List.of(
                SUITE_DEPLOYED,
                "0x" + addressWord(request.tokenAddress()),
                Hash.sha3String(request.factorySalt())),
            "data",
            data);
    receipts.put(
        request.creationTxHash(), receipt(request.creationTxHash(), FACTORY, "", List.of(event)));
    var workContracts = List.of(INITIAL_ISSUANCE, TRADE_SETTLEMENT, FINAL_REDEMPTION);
    for (int i = 0; i < workContracts.size(); i++) {
      String hash = request.setupTxHashes().get(i);
      String contract = address(workContracts.get(i));
      receipts.put(hash, receipt(hash, "", contract, List.of()));
      calls.put(contract + "0xfc0c546a", "0x" + addressWord(request.tokenAddress()));
      calls.put(contract + "0x570ca735", "0x" + addressWord(OPERATOR));
    }

    given(rpc.rpc(eq("eth_getTransactionReceipt"), anyString()))
        .willAnswer(call -> receipts.getOrDefault(call.getArgument(1), json.nullNode()));
    given(rpc.rpc(eq("eth_getCode"), anyString(), eq("0x10")))
        .willReturn(json.getNodeFactory().stringNode("0x6000"));
    given(rpc.rpc(eq("eth_getLogs"), any()))
        .willReturn(
            json.valueToTree(
                List.of(
                    agentAdded(address(INITIAL_ISSUANCE), "0x0"),
                    agentAdded(address(FINAL_REDEMPTION), "0x1"))));

    calls.put(
        FACTORY + "0xc1733f68" + RegistrationEncoding.stringArgument(request.factorySalt()),
        "0x" + addressWord(request.tokenAddress()));
    calls.put(FACTORY + "0x2d5f1187", "0x" + addressWord(AUTHORITY));
    calls.put(AUTHORITY + "0xfabec44a", "0x" + word(4) + word(1) + word(3));
    calls.put(request.tokenAddress() + "0x313ce567", "0x" + word(0));
    calls.put(request.tokenAddress() + "0x18160ddd", "0x" + word(0));
    calls.put(
        request.tokenAddress() + "0x134e18f4", "0x" + addressWord(address(IDENTITY_REGISTRY)));
    calls.put(request.tokenAddress() + "0x6290865d", "0x" + addressWord(address(COMPLIANCE)));
    calls.put(
        address(IDENTITY_REGISTRY) + "0xf11abfd8",
        "0x" + addressWord(address(IDENTITY_REGISTRY_STORAGE)));
    calls.put(
        address(IDENTITY_REGISTRY) + "0xb4f3fcb7",
        "0x" + addressWord(address(TRUSTED_ISSUERS_REGISTRY)));
    calls.put(
        address(IDENTITY_REGISTRY) + "0x3b3e12f4",
        "0x" + addressWord(address(CLAIM_TOPICS_REGISTRY)));
    calls.put(address(COMPLIANCE) + "0x6a3edf28", "0x" + addressWord(request.tokenAddress()));
    calls.put(address(COMPLIANCE) + "0xb2494df3", "0x" + word(32) + word(0));
    calls.put(address(CLAIM_TOPICS_REGISTRY) + "0xdf09d604", "0x" + word(32) + word(1) + word(1));
    calls.put(
        address(TRUSTED_ISSUERS_REGISTRY) + "0xd9dd24c5",
        "0x" + word(32) + word(1) + addressWord(CLAIM_ISSUER));
    calls.put(
        address(TRUSTED_ISSUERS_REGISTRY) + "0x34a89987" + addressWord(CLAIM_ISSUER) + word(1),
        "0x" + word(1));
    calls.put(request.tokenAddress() + "0x8da5cb5b", "0x" + addressWord(OWNER));
    calls.put(address(IDENTITY_REGISTRY) + "0x8da5cb5b", "0x" + addressWord(OWNER));
    calls.put(address(IDENTITY_REGISTRY) + "0x1ffbb064" + addressWord(OPERATOR), "0x" + word(1));
    for (String agent : List.of(address(INITIAL_ISSUANCE), address(FINAL_REDEMPTION))) {
      calls.put(request.tokenAddress() + "0x1ffbb064" + addressWord(agent), "0x" + word(1));
    }
    for (String forbidden : List.of(OWNER, OPERATOR, address(TRADE_SETTLEMENT))) {
      calls.put(request.tokenAddress() + "0x1ffbb064" + addressWord(forbidden), "0x" + word(0));
    }

    given(rpc.registrationCall(anyString(), anyString(), eq("0x10")))
        .willAnswer(call -> calls.get(call.<String>getArgument(0) + call.<String>getArgument(1)));
  }

  @Test
  void 같은_확정_블록에서_공식_팩토리와_역할을_검증하고_증빙을_만든다() {
    // given
    assertThat(verifier.configured()).isTrue();
    // when
    var verified = verifier.verify(work);
    // then
    assertThat(verified.blockHash()).isEqualTo(BLOCK);
    assertThat(verified.implementationVersion()).isEqualTo("4.1.3");
    assertThat(verified.contracts()).hasSize(9);
    assertThat(verified.contracts())
        .filteredOn(c -> c.type() == INITIAL_ISSUANCE)
        .singleElement()
        .satisfies(contract ->
            assertThat(contract.deploymentTxHash()).isEqualTo(request.setupTxHashes().getFirst()));
    assertThat(verified.roles()).hasSize(8);
  }

  @Test
  void 팩토리_이벤트의_salt가_다르면_등록을_거절한다() {
    // given
    var topics =
        (ArrayNode) receipts.get(request.creationTxHash()).path("logs").get(0).path("topics");
    topics.set(2, json.getNodeFactory().stringNode(Hash.sha3String("other-salt")));
    // when
    var result =
        assertThatExceptionOfType(BusinessException.class).isThrownBy(() -> verifier.verify(work));
    // then
    result.satisfies(error ->
        assertThat(error.getErrorCode()).isEqualTo(ChainRegistrationErrorCode.INVALID_CONTRACT));
  }

  @Test
  void 공급량이_있거나_정수_좌수가_아니면_등록을_거절한다() {
    // given
    calls.put(request.tokenAddress() + "0x313ce567", "0x" + word(1));
    // when
    var result =
        assertThatExceptionOfType(BusinessException.class).isThrownBy(() -> verifier.verify(work));
    // then
    result.satisfies(error ->
        assertThat(error.getErrorCode()).isEqualTo(ChainRegistrationErrorCode.INVALID_CONTRACT));
  }

  @Test
  void 승인되지_않은_토큰_에이전트가_있으면_거절한다() {
    // given
    given(rpc.rpc(eq("eth_getLogs"), any()))
        .willReturn(
            json.valueToTree(
                List.of(
                    agentAdded(address(INITIAL_ISSUANCE), "0x0"),
                    agentAdded(address(FINAL_REDEMPTION), "0x1"),
                    agentAdded(OPERATOR, "0x2"))));
    // when
    var result =
        assertThatExceptionOfType(BusinessException.class).isThrownBy(() -> verifier.verify(work));
    // then
    result.satisfies(error ->
        assertThat(error.getErrorCode()).isEqualTo(ChainRegistrationErrorCode.INVALID_ROLE));
  }

  @Test
  void 설정_거래_영수증이_없으면_확정_검증을_대기한다() {
    // given
    receipts.remove(request.setupTxHashes().getFirst());
    // when
    var result =
        assertThatExceptionOfType(BusinessException.class).isThrownBy(() -> verifier.verify(work));
    // then
    result.satisfies(error ->
        assertThat(error.getErrorCode()).isEqualTo(BlockchainQueryErrorCode.BLOCK_NOT_FINALIZED));
  }

  private JsonNode receipt(String hash, String to, String deployed, List<?> logs) {
    return json.valueToTree(
        Map.of(
            "transactionHash",
            hash,
            "blockNumber",
            "0x10",
            "blockHash",
            BLOCK,
            "status",
            "0x1",
            "from",
            OWNER,
            "to",
            to,
            "contractAddress",
            deployed,
            "logs",
            logs));
  }

  private Map<String, Object> agentAdded(String agent, String index) {
    return Map.of(
        "address",
        request.tokenAddress(),
        "topics",
        List.of(AGENT_ADDED, "0x" + addressWord(agent)),
        "blockNumber",
        "0x10",
        "logIndex",
        index);
  }

  private String address(ContractType type) {
    return request.contractAddresses().get(type.key());
  }

  private String addressWord(String address) {
    return "0".repeat(24) + address.substring(2);
  }

  private String word(int value) {
    return "%064x".formatted(value);
  }
}
