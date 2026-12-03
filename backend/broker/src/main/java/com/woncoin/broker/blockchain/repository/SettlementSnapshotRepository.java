package com.woncoin.broker.blockchain.repository;

import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.NOT_FOUND;
import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.SNAPSHOT_CONFLICT;

import com.woncoin.broker.blockchain.service.SettlementReconciliation.Balance;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.ChainBalances;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.Outcome;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.VerifiedTransfer;
import com.woncoin.common.exception.BusinessException;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class SettlementSnapshotRepository {

  private final JdbcClient jdbc;
  private final BlockchainQueryRepository queries;

  public UUID save(
      VerifiedTransfer transfer,
      ChainBalances chain,
      long version,
      List<Balance> balances,
      Outcome outcome) {
    return save(transfer.operationId(), transfer.securityId(), chain, version, balances, outcome);
  }

  public UUID save(
      UUID operationId,
      UUID securityId,
      ChainBalances chain,
      long version,
      List<Balance> balances,
      Outcome outcome) {
    jdbc.sql("SELECT 1 FROM broker.securities WHERE id = :securityId FOR UPDATE")
        .param("securityId", securityId)
        .query(Integer.class)
        .optional()
        .orElseThrow(() -> new BusinessException(NOT_FOUND));
    jdbc.sql(
            """
            SELECT 1 FROM broker.chain_operations
            WHERE id = :operationId AND security_id = :securityId
            """)
        .param("operationId", operationId)
        .param("securityId", securityId)
        .query(Integer.class)
        .optional()
        .orElseThrow(() -> new BusinessException(NOT_FOUND));

    var existing =
        queries.findSnapshotHeaders(securityId, chain.blockHash(), chain.blockNumber(), version);
    if (existing.size() > 1) {
      throw new BusinessException(SNAPSHOT_CONFLICT);
    }
    UUID snapshotId;
    if (existing.isEmpty()) {
      snapshotId = insertSnapshot(securityId, chain, version, balances);
    } else {
      var header = existing.getFirst();
      snapshotId = header.id();
      var expected =
          balances.stream()
              .map(balance ->
                  new com.woncoin.broker.blockchain.dto.LedgerSnapshot.Balance(
                      balance.accountId(),
                      balance.chainQuantity().toString(),
                      balance.ledgerQuantity().toString(),
                      balance.pendingDelta().toString()))
              .toList();
      if (!header.totalSupply().equals(chain.totalSupply().toString())
          || !header.cumulativeBurned().equals(chain.cumulativeBurned().toString())
          || !new HashSet<>(expected)
              .equals(new HashSet<>(queries.findBalances(snapshotId, null)))) {
        throw new BusinessException(SNAPSHOT_CONFLICT);
      }
    }

    if (outcome == Outcome.INVESTIGATE || outcome == Outcome.RETRY_LEDGER_ONLY) {
      saveCase(operationId, snapshotId, outcome);
    }
    return snapshotId;
  }

  private UUID insertSnapshot(
      UUID securityId, ChainBalances chain, long version, List<Balance> balances) {
    UUID id =
        jdbc.sql(
                """
                INSERT INTO broker.ledger_snapshots
                    (security_id, block_hash, block_number, ledger_version, total_supply, cumulative_burned)
                VALUES (:securityId, :hash, :number, :version, :supply, :burned)
                RETURNING id
                """)
            .param("securityId", securityId)
            .param("hash", chain.blockHash())
            .param("number", chain.blockNumber())
            .param("version", version)
            .param("supply", chain.totalSupply())
            .param("burned", chain.cumulativeBurned())
            .query(UUID.class)
            .single();
    for (Balance balance : balances) {
      jdbc.sql(
              """
              INSERT INTO broker.snapshot_balances
                  (snapshot_id, account_id, chain_quantity, ledger_quantity, pending_db_delta)
              VALUES (:snapshotId, :accountId, :chain, :ledger, :pending)
              """)
          .param("snapshotId", id)
          .param("accountId", balance.accountId())
          .param("chain", balance.chainQuantity())
          .param("ledger", balance.ledgerQuantity())
          .param("pending", balance.pendingDelta())
          .update();
    }
    return id;
  }

  private void saveCase(UUID operationId, UUID snapshotId, Outcome outcome) {
    boolean ledgerOnly = outcome == Outcome.RETRY_LEDGER_ONLY;
    jdbc.sql(
            """
            INSERT INTO broker.reconciliation_cases
                (operation_id, snapshot_id, status, difference_code, mismatch_details)
            SELECT :operationId, :snapshotId, :status, :code,
                   jsonb_build_object('snapshotId', CAST(:snapshotId AS uuid))
            WHERE NOT EXISTS (
                SELECT 1 FROM broker.reconciliation_cases
                WHERE operation_id = :operationId AND snapshot_id = :snapshotId
            )
            """)
        .param("operationId", operationId)
        .param("snapshotId", snapshotId)
        .param("status", ledgerOnly ? "RETRY_PENDING" : "OPEN")
        .param("code", ledgerOnly ? "BC-007" : "BC-008")
        .update();
  }
}
