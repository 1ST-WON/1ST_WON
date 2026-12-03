package com.woncoin.broker.blockchain.repository;

import com.woncoin.broker.blockchain.dto.LedgerSnapshot.Balance;
import com.woncoin.broker.blockchain.dto.OperationStatus.EventEvidence;
import com.woncoin.broker.blockchain.dto.OperationStatus.Step;
import com.woncoin.broker.blockchain.dto.TransactionAttempt;
import com.woncoin.broker.blockchain.dto.TransactionAttempt.SubmissionStatus;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.sql.Types;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class BlockchainQueryRepository {

  private static final String ATTEMPT_COLUMNS =
      """
      SELECT a.id, a.operation_id, a.step_id, a.chain_id, a.nonce, a.signer_address, a.tx_hash,
             a.submission_status, a.submitted_at, a.receipt_status, a.block_number, a.block_hash,
             a.failure_code
      FROM broker.chain_attempts a
      """;

  private final JdbcClient jdbc;

  public Optional<Operation> findOperation(UUID id, long chainId) {
    return jdbc.sql(
            """
            SELECT phase, failure_code FROM broker.chain_operations
            WHERE id = :id AND chain_id = :chainId
            """)
        .param("id", id)
        .param("chainId", chainId)
        .query((row, index) -> new Operation(row.getString("phase"), row.getString("failure_code")))
        .optional();
  }

  public List<Step> findSteps(UUID operationId) {
    return jdbc.sql(
            """
            SELECT id, step_type, sequence, status FROM broker.chain_operation_steps
            WHERE operation_id = :operationId ORDER BY sequence
            """)
        .param("operationId", operationId)
        .query((row, index) ->
            new Step(
                row.getObject("id", UUID.class),
                row.getString("step_type"),
                row.getInt("sequence"),
                row.getString("status")))
        .list();
  }

  public List<TransactionAttempt> findAttempts(UUID operationId) {
    return jdbc.sql(
            ATTEMPT_COLUMNS
                + """
                JOIN broker.chain_operation_steps s ON s.id = a.step_id
                WHERE a.operation_id = :operationId
                ORDER BY s.sequence, COALESCE(a.submitted_at, a.signed_at) NULLS FIRST, a.id
                """)
        .param("operationId", operationId)
        .query((row, index) -> attempt(row))
        .list();
  }

  public Optional<TransactionAttempt> findAttempt(long chainId, String hash) {
    return jdbc.sql(ATTEMPT_COLUMNS + "WHERE a.chain_id = :chainId AND a.tx_hash = :hash")
        .param("chainId", chainId)
        .param("hash", hash)
        .query((row, index) -> attempt(row))
        .optional();
  }

  public List<EventEvidence> findEvidence(UUID operationId) {
    return jdbc.sql(
            """
            SELECT e.attempt_id, e.tx_hash, e.log_index, e.emitter_address,
                   e.event_signature, e.block_hash, e.status
            FROM broker.chain_events e
            JOIN broker.chain_attempts a ON a.id = e.attempt_id
            WHERE a.operation_id = :operationId
            ORDER BY e.block_number, e.log_index, e.tx_hash
            """)
        .param("operationId", operationId)
        .query((row, index) ->
            new EventEvidence(
                row.getObject("attempt_id", UUID.class),
                row.getString("tx_hash"),
                row.getInt("log_index"),
                row.getString("emitter_address"),
                row.getString("event_signature"),
                row.getString("block_hash"),
                row.getString("status")))
        .list();
  }

  public List<SnapshotHeader> findSnapshotHeaders(UUID securityId, String hash, long blockNumber) {
    return findSnapshotHeaders(securityId, hash, blockNumber, null);
  }

  public List<SnapshotHeader> findSnapshotHeaders(
      UUID securityId, String hash, long blockNumber, Long version) {
    return jdbc.sql(
            """
            SELECT id, ledger_version, total_supply, cumulative_burned FROM broker.ledger_snapshots
            WHERE security_id = :securityId AND block_hash = :hash AND block_number = :blockNumber
              AND (CAST(:version AS BIGINT) IS NULL OR ledger_version = :version)
            ORDER BY ledger_version DESC, id LIMIT 2
            """)
        .param("securityId", securityId)
        .param("hash", hash)
        .param("blockNumber", blockNumber)
        .param("version", version, Types.BIGINT)
        .query((row, index) ->
            new SnapshotHeader(
                row.getObject("id", UUID.class),
                row.getLong("ledger_version"),
                integerText(row, "total_supply"),
                integerText(row, "cumulative_burned")))
        .list();
  }

  public List<Balance> findBalances(UUID snapshotId, UUID accountId) {
    return jdbc.sql(
            """
            SELECT account_id, chain_quantity, ledger_quantity, pending_db_delta
            FROM broker.snapshot_balances
            WHERE snapshot_id = :snapshotId
              AND (CAST(:accountId AS UUID) IS NULL OR account_id = :accountId)
            ORDER BY account_id
            """)
        .param("snapshotId", snapshotId)
        .param("accountId", accountId, Types.OTHER)
        .query((row, index) ->
            new Balance(
                row.getObject("account_id", UUID.class),
                integerText(row, "chain_quantity"),
                integerText(row, "ledger_quantity"),
                integerText(row, "pending_db_delta")))
        .list();
  }

  private TransactionAttempt attempt(ResultSet row) throws SQLException {
    Timestamp submittedAt = row.getTimestamp("submitted_at");
    return new TransactionAttempt(
        row.getObject("operation_id", UUID.class),
        row.getObject("id", UUID.class),
        row.getObject("step_id", UUID.class),
        row.getString("chain_id"),
        integerText(row, "nonce"),
        row.getString("signer_address"),
        row.getString("tx_hash"),
        SubmissionStatus.valueOf(row.getString("submission_status")),
        submittedAt == null ? null : submittedAt.toInstant(),
        row.getObject("receipt_status", Integer.class),
        row.getString("block_number"),
        row.getString("block_hash"),
        row.getString("failure_code"));
  }

  private String integerText(ResultSet row, String column) throws SQLException {
    var value = row.getBigDecimal(column);
    return value == null ? null : value.toBigIntegerExact().toString();
  }

  public record Operation(String phase, String failureCode) {}

  public record SnapshotHeader(
      UUID id, long ledgerVersion, String totalSupply, String cumulativeBurned) {}
}
