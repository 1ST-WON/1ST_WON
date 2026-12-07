package com.woncoin.broker.trading.repository;

import com.woncoin.broker.trading.dto.ExecutionApi.Page;
import com.woncoin.broker.trading.dto.ReconciliationApi.Case;
import com.woncoin.broker.trading.dto.ReconciliationApi.CaseStatus;
import com.woncoin.broker.trading.dto.ReconciliationApi.Filter;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;

@Repository
@RequiredArgsConstructor
public class ReconciliationRepository {
  private static final String ACTION =
      """
      (SELECT a.action FROM broker.reconciliation_actions a WHERE a.case_id=c.id
       ORDER BY a.occurred_at DESC,a.id DESC LIMIT 1) AS action
      """;

  private static final String VIEW =
      """
      SELECT c.*,o.operation_type,o.security_id,s.security_code,
          (c.status <> 'RESOLVED' AND c.difference_code='BC-007'
           AND e.id IS NOT NULL AND NOT EXISTS (
              SELECT 1 FROM broker.integration_outboxes event WHERE event.aggregate_id=c.id::text
                AND event.event_type='TRADE_LEDGER_RETRY' AND event.status='PENDING'
           ) AND EXISTS (
              SELECT 1 FROM broker.chain_attempts a
              JOIN broker.chain_operation_steps step ON step.id=a.step_id
              WHERE a.operation_id=o.id AND step.step_type='TRANSFER'
                AND a.submission_status='FINALIZED' AND a.receipt_status=1
                AND a.block_hash=snap.block_hash)) AS can_retry,
      """
          + ACTION;
  private static final String VIEW_FROM =
      """
      FROM broker.reconciliation_cases c
      JOIN broker.chain_operations o ON o.id=c.operation_id
      JOIN broker.securities s ON s.id=o.security_id
      LEFT JOIN broker.ledger_snapshots snap ON snap.id=c.snapshot_id AND snap.security_id=o.security_id
      LEFT JOIN broker.executions e ON o.operation_type='EXECUTION'
           AND e.id=o.business_id AND e.security_id=o.security_id
      """;

  private final JdbcClient jdbc;
  private final ObjectMapper mapper;

  public Page<Case> list(Filter filter) {
    String from =
        """
         WHERE (CAST(:status AS text) IS NULL OR c.status=:status)
           AND (CAST(:hash AS text) IS NULL OR EXISTS (
               SELECT 1 FROM broker.chain_attempts a WHERE a.operation_id=c.operation_id
                 AND a.tx_hash=:hash))
        """;
    long count =
        filterQuery("SELECT count(*) FROM broker.reconciliation_cases c " + from, filter)
            .query(Long.class)
            .single();
    var items =
        filterQuery(VIEW + VIEW_FROM + from + " ORDER BY c.id LIMIT :size OFFSET :offset", filter)
            .param("size", filter.size())
            .param("offset", (long) filter.page() * filter.size())
            .query((row, index) -> view(row))
            .list();
    return new Page<>(items, filter.page(), filter.size(), count);
  }

  public Optional<Case> find(UUID id) {
    return jdbc.sql(VIEW + VIEW_FROM + "WHERE c.id=?")
        .param(id)
        .query((row, index) -> view(row))
        .optional();
  }

  public Optional<RetryTarget> lock(UUID id) {
    return jdbc.sql(
            """
            SELECT c.status,c.difference_code,c.operation_id,o.security_id,c.snapshot_id,e.trade_id,
                   snap.block_hash,snap.ledger_version,
                   EXISTS (SELECT 1 FROM broker.chain_attempts a
                           JOIN broker.chain_operation_steps s ON s.id=a.step_id
                           WHERE a.operation_id=o.id AND s.step_type='TRANSFER'
                             AND a.submission_status='FINALIZED' AND a.receipt_status=1
                             AND a.block_hash=snap.block_hash) AS finalized
            FROM broker.reconciliation_cases c
            JOIN broker.chain_operations o ON o.id=c.operation_id
            JOIN broker.ledger_snapshots snap ON snap.id=c.snapshot_id AND snap.security_id=o.security_id
            LEFT JOIN broker.executions e ON o.operation_type='EXECUTION'
                  AND e.id=o.business_id AND e.security_id=o.security_id
            WHERE c.id=? FOR UPDATE OF c
            """)
        .param(id)
        .query((r, i) ->
            new RetryTarget(
                CaseStatus.valueOf(r.getString(1)),
                r.getString(2),
                r.getObject(3, UUID.class),
                r.getObject(4, UUID.class),
                r.getObject(5, UUID.class),
                r.getString(6),
                r.getString(7),
                r.getLong(8),
                r.getBoolean(9)))
        .optional();
  }

  public boolean queued(UUID caseId) {
    return jdbc.sql(
            """
            SELECT EXISTS (SELECT 1 FROM broker.integration_outboxes
                           WHERE event_type='TRADE_LEDGER_RETRY' AND aggregate_id=? AND status='PENDING')
            """)
        .param(caseId.toString())
        .query(Boolean.class)
        .single();
  }

  public boolean pending(Job job) {
    return jdbc.sql(
            """
            SELECT EXISTS (SELECT 1 FROM broker.integration_outboxes WHERE id=? AND aggregate_id=?
                            AND event_type='TRADE_LEDGER_RETRY' AND status='PENDING')
            """)
        .params(job.id(), job.caseId().toString())
        .query(Boolean.class)
        .single();
  }

  public void enqueue(UUID caseId, long actor, String reason) {
    change(caseId, CaseStatus.RETRY_PENDING, actor, "RETRY_REQUESTED", reason);
    jdbc.sql(
            """
            INSERT INTO broker.integration_outboxes(event_type,aggregate_id,payload)
            VALUES ('TRADE_LEDGER_RETRY', ?, jsonb_build_object('actorId',CAST(? AS bigint)))
            """)
        .params(caseId.toString(), actor)
        .update();
  }

  public List<Job> pending() {
    return jdbc.sql(
            """
            SELECT b.id,c.id,e.trade_id,CAST(b.payload->>'actorId' AS bigint)
            FROM broker.integration_outboxes b
            JOIN broker.reconciliation_cases c ON c.id::text=b.aggregate_id
            JOIN broker.chain_operations o ON o.id=c.operation_id
            JOIN broker.executions e ON e.id=o.business_id AND o.operation_type='EXECUTION'
            WHERE b.event_type='TRADE_LEDGER_RETRY' AND b.status='PENDING'
            ORDER BY b.created_at,b.id LIMIT 50
            """)
        .query((r, i) ->
            new Job(
                r.getObject(1, UUID.class),
                r.getObject(2, UUID.class),
                r.getString(3),
                r.getLong(4)))
        .list();
  }

  public boolean finish(Job job, CaseStatus status, String action, String reason) {
    int changed =
        jdbc.sql(
                """
                UPDATE broker.integration_outboxes SET status='DELIVERED',delivered_at=now()
                WHERE id=? AND event_type='TRADE_LEDGER_RETRY' AND aggregate_id=? AND status='PENDING'
                """)
            .params(job.id(), job.caseId().toString())
            .update();
    if (changed == 1) {
      change(job.caseId(), status, job.actor(), action, reason);
    }
    return changed == 1;
  }

  private void change(UUID id, CaseStatus status, long actor, String action, String reason) {
    jdbc.sql(
            """
            UPDATE broker.reconciliation_cases SET status=?,
              resolved_at=CASE WHEN ?='RESOLVED' THEN now() ELSE NULL END WHERE id=?
            """)
        .params(status.name(), status.name(), id)
        .update();
    jdbc.sql(
            """
            INSERT INTO broker.reconciliation_actions(case_id,actor_id,action,reason)
            VALUES (?,?,?,?)
            """)
        .params(id, actor, action, reason)
        .update();
  }

  private JdbcClient.StatementSpec filterQuery(String sql, Filter filter) {
    return jdbc.sql(sql)
        .param("status", filter.status() == null ? null : filter.status().name(), Types.VARCHAR)
        .param(
            "hash",
            filter.txHash() == null ? null : filter.txHash().toLowerCase(Locale.ROOT),
            Types.VARCHAR);
  }

  private Case view(ResultSet row) throws SQLException {
    UUID id = row.getObject("id", UUID.class);
    return new Case(
        id,
        CaseStatus.valueOf(row.getString("status")),
        mapper.readTree(row.getString("mismatch_details")),
        row.getObject("operation_id", UUID.class),
        row.getString("action"),
        row.getString("difference_code"),
        row.getString("operation_type"),
        row.getObject("security_id", UUID.class),
        row.getString("security_code"),
        row.getBoolean("can_retry")
            ? Map.of("retry", "/api/v1/reconciliation-cases/" + id + "/retries")
            : Map.of());
  }

  public record RetryTarget(
      CaseStatus status,
      String differenceCode,
      UUID operationId,
      UUID securityId,
      UUID snapshotId,
      String tradeId,
      String blockHash,
      long version,
      boolean finalized) {
    public boolean retryable() {
      return status != CaseStatus.RESOLVED
          && "BC-007".equals(differenceCode)
          && tradeId != null
          && finalized;
    }
  }

  public record Job(UUID id, UUID caseId, String tradeId, long actor) {}
}
