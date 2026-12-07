package com.woncoin.broker.blockchain.repository;

import com.woncoin.broker.blockchain.dto.ChainHistory.Filter;
import com.woncoin.broker.blockchain.dto.ChainHistory.Item;
import com.woncoin.broker.blockchain.dto.ChainHistory.Page;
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

  private static final String HISTORY_FROM =
      """
      FROM broker.chain_operations o JOIN broker.securities s ON s.id=o.security_id
      """;
  private static final String HISTORY_SELECT =
      """
      SELECT o.id,o.security_id,s.security_code,s.name,o.operation_type,o.phase,o.status,o.created_at,
             (SELECT count(*) FROM broker.chain_attempts a WHERE a.operation_id=o.id) AS attempts
      """;
  private static final String HISTORY_FILTER =
      """
      WHERE o.chain_id=:chainId
        AND (CAST(:securityId AS uuid) IS NULL OR o.security_id=:securityId)
        AND (CAST(:operationType AS text) IS NULL OR o.operation_type=:operationType)
        AND (CAST(:status AS text) IS NULL OR o.status=:status)
      """;

  private static final String ATTEMPT_COLUMNS =
      """
      SELECT a.id, a.operation_id, a.step_id, a.chain_id, a.nonce, a.signer_address, a.tx_hash,
             a.submission_status, a.submitted_at, a.receipt_status, a.block_number, a.block_hash,
             a.failure_code
      FROM broker.chain_attempts a
      """;

  private final JdbcClient jdbc;

  public Page history(Filter filter, long chainId) {
    long count =
        historyQuery("SELECT count(*) " + HISTORY_FROM + HISTORY_FILTER, filter, chainId)
            .query(Long.class)
            .single();
    var items =
        historyQuery(
                HISTORY_SELECT
                    + HISTORY_FROM
                    + HISTORY_FILTER
                    + " ORDER BY o.created_at DESC,o.id DESC LIMIT :size OFFSET :offset",
                filter,
                chainId)
            .param("size", filter.size())
            .param("offset", (long) filter.page() * filter.size())
            .query((row, index) -> historyItem(row))
            .list();
    return new Page(items, filter.page(), filter.size(), count);
  }

  public Optional<Item> historyItem(UUID id, long chainId) {
    return jdbc.sql(HISTORY_SELECT + HISTORY_FROM + " WHERE o.id=:id AND o.chain_id=:chainId")
        .param("id", id)
        .param("chainId", chainId)
        .query((row, index) -> historyItem(row))
        .optional();
  }

  private JdbcClient.StatementSpec historyQuery(String sql, Filter filter, long chainId) {
    return jdbc.sql(sql)
        .param("chainId", chainId)
        .param("securityId", filter.securityId(), Types.OTHER)
        .param("operationType", filter.operationType(), Types.VARCHAR)
        .param("status", filter.status(), Types.VARCHAR);
  }

  private Item historyItem(ResultSet row) throws SQLException {
    return new Item(
        row.getObject("id", UUID.class),
        row.getObject("security_id", UUID.class),
        row.getString("security_code"),
        row.getString("name"),
        row.getString("operation_type"),
        row.getString("phase"),
        row.getString("status"),
        row.getTimestamp("created_at").toInstant(),
        row.getLong("attempts"));
  }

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
