package com.woncoin.broker.blockchain.dto;

import java.util.List;
import java.util.UUID;

public record LedgerSnapshot(
    String blockHash,
    List<Balance> balances,
    String totalSupply,
    String cumulativeBurned,
    String pendingDbDelta) {

  public record Balance(
      UUID accountId, String chainQuantity, String ledgerQuantity, String pendingDbDelta) {}
}
