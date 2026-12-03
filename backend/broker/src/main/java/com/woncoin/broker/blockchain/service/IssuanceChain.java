package com.woncoin.broker.blockchain.service;

import java.math.BigInteger;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.web3j.abi.FunctionEncoder;
import org.web3j.abi.TypeEncoder;
import org.web3j.abi.datatypes.Address;
import org.web3j.abi.datatypes.DynamicArray;
import org.web3j.abi.datatypes.Function;
import org.web3j.abi.datatypes.Type;
import org.web3j.abi.datatypes.generated.Bytes32;
import org.web3j.abi.datatypes.generated.Uint256;
import org.web3j.crypto.Hash;
import org.web3j.utils.Numeric;
import tools.jackson.databind.JsonNode;

@Component
@RequiredArgsConstructor
public class IssuanceChain {
  public static final String ALLOCATION_ISSUED_TOPIC =
      Hash.sha3String("AllocationIssued(bytes32,bytes32,uint256)");
  public static final String TRANSFER_TOPIC = Hash.sha3String("Transfer(address,address,uint256)");
  public static final String REDEMPTION_COMPLETED_TOPIC =
      Hash.sha3String("RedemptionCompleted(bytes32,bytes32,uint256)");
  public static final String TRANSFER_TOPIC = Hash.sha3String("Transfer(address,address,uint256)");
  private final SepoliaRpc rpc;

  private static DynamicArray<Address> addresses(List<String> addresses) {
    return new DynamicArray<>(Address.class, addresses.stream().map(Address::new).toList());
  }

  private static DynamicArray<Uint256> amounts(List<BigInteger> amounts) {
    return new DynamicArray<>(Uint256.class, amounts.stream().map(Uint256::new).toList());
  }

  public static String manifestHash(
      String token, BigInteger total, List<String> wallets, List<BigInteger> units) {
    return Hash.sha3(
        "0x"
            + FunctionEncoder.encodeConstructor(
                List.of(
                    new Address(token), new Uint256(total), addresses(wallets), amounts(units))));
  }

  public static String workKey(java.util.UUID id) {
    return Hash.sha3String("INITIAL_ISSUANCE:" + id);
  }

  public static String unpauseData() {
    return encode("unpauseForIssuance");
  }

  public static String issueData(String key, List<String> wallets, List<BigInteger> units) {
    return encode(
        "issue",
        new Bytes32(Numeric.hexStringToByteArray(key)),
        addresses(wallets),
        amounts(units));
  }

  public static String word(BigInteger value) {
    return TypeEncoder.encode(new Uint256(value));
  }

  private static String encode(String name, Type... arguments) {
    return FunctionEncoder.encode(new Function(name, List.of(arguments), List.of()));
  }

  public String verifyApproval(
      String hash, String owner, String target, String token, String manifest, BigInteger total) {
    return verifyApproval(
        hash, owner, target, token, manifest, total, "approveAllocation", "allocationHash");
  }

  public String verifyRedemptionApproval(
      String hash, String owner, String target, String token, String manifest, BigInteger total) {
    return verifyApproval(
        hash, owner, target, token, manifest, total, "approveRedemption", "approvedHash");
  }

  private String verifyApproval(
      String hash,
      String owner,
      String target,
      String token,
      String manifest,
      BigInteger total,
      String approvalFunction,
      String hashGetter) {
    rpc.confirmNetwork();
    JsonNode receipt = receipt(hash);
    if (receipt.isNull() || !"0x1".equals(field(receipt, "status"))) return null;
    String block = field(receipt, "blockHash");
    try {
      if (!isCanonical(receipt, block)) return null;
    } catch (com.woncoin.common.exception.BusinessException failure) {
      if (failure.getErrorCode()
          == com.woncoin.broker.blockchain.BlockchainQueryErrorCode.BLOCK_NOT_FINALIZED)
        return null;
      throw failure;
    }
    JsonNode tx = rpc.rpc("eth_getTransactionByHash", hash);
    String input =
        encode(
            approvalFunction,
            new Bytes32(Numeric.hexStringToByteArray(manifest)),
            new Uint256(total));
    if (!hash.equalsIgnoreCase(field(tx, "hash"))
        || !owner.equalsIgnoreCase(field(tx, "from"))
        || !target.equalsIgnoreCase(field(tx, "to"))
        || !block.equalsIgnoreCase(field(tx, "blockHash"))
        || !input.equalsIgnoreCase(field(tx, "input"))) return null;
    if (!manifest.equalsIgnoreCase(view(target, encode(hashGetter), block))
        || !owner.equalsIgnoreCase("0x" + view(token, encode("owner"), block).substring(26))
        || !token.equalsIgnoreCase("0x" + view(target, encode("token"), block).substring(26))
        || !("0x" + word(total)).equalsIgnoreCase(view(target, encode("approvedTotal"), block)))
      return null;
    return block;
  }

  public JsonNode receipt(String hash) {
    JsonNode receipt = rpc.rpc("eth_getTransactionReceipt", hash);
    if (!receipt.isNull() && !hash.equalsIgnoreCase(field(receipt, "transactionHash"))) {
      throw new IllegalStateException("Unexpected transaction receipt");
    }
    return receipt;
  }

  public boolean isCanonical(JsonNode receipt, String block) {
    return block.matches("0x[0-9a-f]{64}")
        && rpc.finalizedBlockNumber(block).equals(rpc.quantity(receipt.path("blockNumber")));
  }

  public static String field(JsonNode value, String field) {
    return value.path(field).stringValue("");
  }

  private String view(String target, String data, String block) {
    String result =
        rpc.rpc(
                "eth_call",
                Map.of("to", target, "data", data),
                Map.of("blockHash", block, "requireCanonical", true))
            .stringValue("");
    if (!result.matches("0x[0-9a-fA-F]{64}"))
      throw new IllegalStateException("Unexpected call result");
    return result;
  }

  public static String pauseKey(java.util.UUID id) {
    return Hash.sha3String("CLOSEOUT_PAUSE:" + id);
  }

  public static String redemptionKey(java.util.UUID id) {
    return Hash.sha3String("FINAL_REDEMPTION:" + id);
  }

  public static String pauseData() {
    return encode("pauseTransfers");
  }

  public static String redeemData(String key, List<String> wallets, List<BigInteger> units) {
    return encode(
        "redeem",
        new Bytes32(Numeric.hexStringToByteArray(key)),
        addresses(wallets),
        amounts(units));
  }

  public String latestFinalizedHash() {
    rpc.confirmNetwork();
    String block = field(rpc.rpc("eth_getBlockByNumber", "finalized", false), "hash");
    if (!block.matches("0x[0-9a-f]{64}"))
      throw new IllegalStateException("Finalized block unavailable");
    return block;
  }

  public boolean paused(String token, String block) {
    return Numeric.toBigInt(view(token, encode("paused"), block)).equals(BigInteger.ONE);
  }

  public boolean frozen(String token, String address, String block) {
    var holder = new Address(address);
    return Numeric.toBigInt(view(token, encode("isFrozen", holder), block)).signum() != 0
        || Numeric.toBigInt(view(token, encode("getFrozenTokens", holder), block)).signum() != 0;
  }

  public BigInteger supply(String token, String block) {
    return Numeric.toBigInt(view(token, encode("totalSupply"), block));
  }

  public BigInteger balance(String token, String address, String block) {
    return Numeric.toBigInt(view(token, encode("balanceOf", new Address(address)), block));
  }
}
