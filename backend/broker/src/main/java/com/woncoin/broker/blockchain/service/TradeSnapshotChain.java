package com.woncoin.broker.blockchain.service;

import com.woncoin.broker.blockchain.service.SettlementReconciliation.ChainBalances;
import java.math.BigInteger;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class TradeSnapshotChain {
  private final SepoliaRpc rpc;
  private final IssuanceChain reads;

  public FinalizedBlock block(String hash) {
    long height = rpc.finalizedBlockNumber(hash).longValueExact();
    var block = rpc.rpc("eth_getBlockByHash", hash, false);
    if (!hash.equalsIgnoreCase(block.path("hash").stringValue(""))) {
      throw new IllegalStateException("Unexpected snapshot block");
    }
    long timestamp = rpc.quantity(block.path("timestamp")).longValueExact();
    return new FinalizedBlock(hash, height, Instant.ofEpochSecond(timestamp));
  }

  public ChainBalances balances(
      FinalizedBlock block, String token, Map<UUID, String> wallets, BigInteger cumulativeBurned) {
    BigInteger supply = reads.supply(token, block.hash());
    var quantities = new LinkedHashMap<UUID, BigInteger>();
    wallets.forEach(
        (account, address) -> quantities.put(account, reads.balance(token, address, block.hash())));
    return new ChainBalances(block.hash(), block.height(), supply, cumulativeBurned, quantities);
  }

  public record FinalizedBlock(String hash, long height, Instant timestamp) {}
}
