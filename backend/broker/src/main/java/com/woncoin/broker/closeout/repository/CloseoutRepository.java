package com.woncoin.broker.closeout.repository;

import java.math.BigInteger;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class CloseoutRepository {
  private final JdbcClient jdbc;

  public record Security(long version, String status) {}

  public record Closeout(
      UUID id,
      UUID security,
      UUID snapshot,
      String hash,
      BigInteger total,
      String status,
      String ledger) {}

  public record Holding(UUID account, String wallet, BigInteger units) {}

  public record Attempt(UUID operation, UUID attempt, String hash, String block, long height) {}

  public Optional<Security> lock(UUID security) {
    return jdbc.sql("SELECT version,lifecycle_status FROM broker.securities WHERE id=? FOR UPDATE")
        .param(security)
        .query((r, i) -> new Security(r.getLong(1), r.getString(2)))
        .optional();
  }

  public Optional<Closeout> find(UUID id) {
    return jdbc.sql("SELECT * FROM broker.closeouts WHERE id=?")
        .param(id)
        .query((r, i) ->
            new Closeout(
                id,
                r.getObject("security_id", UUID.class),
                r.getObject("snapshot_id", UUID.class),
                r.getString("manifest_hash"),
                r.getBigDecimal("approved_total") == null
                    ? null
                    : r.getBigDecimal("approved_total").toBigIntegerExact(),
                r.getString("status"),
                r.getString("ledger_status")))
        .optional();
  }

  public Optional<UUID> bySecurity(UUID security) {
    return jdbc.sql("SELECT id FROM broker.closeouts WHERE security_id=?")
        .param(security)
        .query(UUID.class)
        .optional();
  }

  public UUID start(UUID security) {
    jdbc.sql(
            "UPDATE broker.securities SET lifecycle_status='CLOSING',trading_status='CLOSED',version=version+1 WHERE id=?")
        .param(security)
        .update();
    return jdbc.sql("INSERT INTO broker.closeouts(security_id) VALUES (?) RETURNING id")
        .param(security)
        .query(UUID.class)
        .single();
  }

  public List<String> blockers(UUID security) {
    return jdbc.sql(
            """
            WITH subject AS (SELECT CAST(? AS uuid) AS id)
            SELECT blocker FROM (
              SELECT 'OPEN_ORDERS' AS blocker WHERE EXISTS (
                SELECT 1 FROM broker.trade_orders o,subject s WHERE o.security_id=s.id
                  AND o.status NOT IN ('FILLED','CANCELLED','REJECTED'))
              UNION ALL SELECT 'ACTIVE_RESERVATIONS' WHERE EXISTS (
                SELECT 1 FROM broker.order_reservations r JOIN broker.trade_orders o ON o.id=r.order_id,subject s
                  WHERE o.security_id=s.id AND r.status IN ('RESERVED','PARTIALLY_CONSUMED')
                UNION ALL SELECT 1 FROM broker.execution_reservations r JOIN broker.executions e ON e.id=r.execution_id,subject s
                  WHERE e.security_id=s.id AND r.status='RESERVED'
                UNION ALL SELECT 1 FROM broker.positions p,subject s WHERE p.security_id=s.id AND p.reserved_quantity>0)
              UNION ALL SELECT 'UNSETTLED_EXECUTIONS' WHERE EXISTS (
                SELECT 1 FROM broker.executions e LEFT JOIN broker.cash_settlements c ON c.execution_id=e.id,subject s
                  WHERE e.security_id=s.id AND (e.status<>'COMPLETED' OR c.status IS DISTINCT FROM 'SETTLED'))
              UNION ALL SELECT 'UNRESOLVED_CHAIN_WORK' WHERE EXISTS (
                SELECT 1 FROM broker.chain_operations o,subject s WHERE o.security_id=s.id
                  AND o.operation_type NOT IN ('CLOSEOUT_PAUSE','REDEMPTION') AND o.status NOT IN ('COMPLETED','FAILED'))
              UNION ALL SELECT 'UNRESOLVED_RECONCILIATION' WHERE EXISTS (
                SELECT 1 FROM broker.reconciliation_cases c JOIN broker.chain_operations o ON o.id=c.operation_id,subject s
                  WHERE o.security_id=s.id AND c.status<>'RESOLVED')
              UNION ALL SELECT 'INCOMPLETE_PAYOUTS' WHERE EXISTS (
                SELECT 1 FROM broker.funding_payouts f JOIN broker.initial_issuances i ON i.id=f.issuance_id,subject s
                  WHERE i.security_id=s.id AND f.status<>'PAID'
                UNION ALL SELECT 1 FROM broker.distribution_rounds d,subject s
                  WHERE d.security_id=s.id AND d.status<>'COMPLETED'
                UNION ALL SELECT 1 FROM broker.payout_requests p JOIN broker.distribution_rounds d ON d.id=p.round_id,subject s
                  WHERE d.security_id=s.id AND p.status<>'COMPLETED'
                UNION ALL SELECT 1 FROM broker.distribution_lines l JOIN broker.distribution_rounds d ON d.id=l.round_id,subject s
                  WHERE d.security_id=s.id AND l.status NOT IN ('PAID','ZERO_AMOUNT') )
            ) blockers ORDER BY blocker
            """)
        .param(security)
        .query(String.class)
        .list();
  }

  public List<Holding> holdings(UUID security) {
    return jdbc.sql(
            """
            SELECT p.account_id,w.wallet_address,p.confirmed_quantity
            FROM broker.positions p LEFT JOIN broker.wallet_bindings w ON w.account_id=p.account_id
              AND w.chain_id=11155111 AND w.status='ACTIVE'
            WHERE p.security_id=? AND p.confirmed_quantity>0 ORDER BY w.wallet_address
            """)
        .param(security)
        .query((r, i) ->
            new Holding(
                r.getObject(1, UUID.class), r.getString(2), r.getBigDecimal(3).toBigIntegerExact()))
        .list();
  }

  public long version(UUID security) {
    return jdbc.sql(
            "SELECT coalesce(max(ledger_version),0) FROM broker.rights_ledger_entries WHERE security_id=?")
        .param(security)
        .query(Long.class)
        .single();
  }

  public List<Holding> manifest(UUID id) {
    return jdbc.sql(
            "SELECT account_id,wallet_address,quantity FROM broker.redemption_manifest_lines WHERE closeout_id=? ORDER BY wallet_address")
        .param(id)
        .query((r, i) ->
            new Holding(
                r.getObject(1, UUID.class), r.getString(2), r.getBigDecimal(3).toBigIntegerExact()))
        .list();
  }

  public List<UUID> operations(UUID id) {
    return jdbc.sql(
            "SELECT id FROM broker.chain_operations WHERE business_id=? AND operation_type IN ('CLOSEOUT_PAUSE','REDEMPTION') ORDER BY created_at,id")
        .param(id)
        .query(UUID.class)
        .list();
  }

  public Optional<Attempt> finalized(UUID id, String type, String step) {
    return jdbc.sql(
            """
            SELECT o.id,a.id,a.tx_hash,a.block_hash,a.block_number FROM broker.chain_operations o
            JOIN broker.chain_operation_steps s ON s.operation_id=o.id AND s.step_type=?
            JOIN broker.chain_attempts a ON a.step_id=s.id AND a.submission_status='FINALIZED' AND a.receipt_status=1
            WHERE o.business_id=? AND o.operation_type=? AND o.status='RECONCILING'
            """)
        .params(step, id, type)
        .query((r, i) ->
            new Attempt(
                r.getObject(1, UUID.class),
                r.getObject(2, UUID.class),
                r.getString(3),
                r.getString(4),
                r.getLong(5)))
        .optional();
  }

  public boolean failed(UUID id) {
    return jdbc.sql(
            "SELECT EXISTS(SELECT 1 FROM broker.chain_operations WHERE business_id=? AND operation_type IN ('CLOSEOUT_PAUSE','REDEMPTION') AND status='FAILED')")
        .param(id)
        .query(Boolean.class)
        .single();
  }

  public List<UUID> pending() {
    return jdbc.sql(
            "SELECT id FROM broker.closeouts WHERE status IN ('PREPARING','BLOCKED','PAUSING','REDEEMING') ORDER BY id")
        .query(UUID.class)
        .list();
  }

  public void state(UUID id, String state) {
    jdbc.sql("UPDATE broker.closeouts SET status=? WHERE id=?").params(state, id).update();
  }

  public void freeze(
      Closeout closeout, UUID snapshot, String hash, BigInteger total, List<Holding> lines) {
    for (var line : lines) {
      jdbc.sql(
              "INSERT INTO broker.redemption_manifest_lines(closeout_id,account_id,wallet_address,quantity) VALUES (?,?,?,?)")
          .params(closeout.id(), line.account(), line.wallet(), line.units())
          .update();
    }
    jdbc.sql(
            "UPDATE broker.closeouts SET snapshot_id=?,manifest_hash=?,approved_total=?,status='WAITING_APPROVAL',ledger_status='PENDING' WHERE id=?")
        .params(snapshot, hash, total, closeout.id())
        .update();
  }

  public void approve(Closeout closeout, UUID operation, String owner, String hash, String block) {
    jdbc.sql(
            """
            INSERT INTO broker.owner_approvals(operation_id,manifest_hash,signer_address,tx_hash,status,verified_block_hash,verified_at)
            VALUES (?,?,?,?,'VERIFIED',?,now())
            """)
        .params(operation, closeout.hash(), owner, hash, block)
        .update();
    state(closeout.id(), "REDEEMING");
    jdbc.sql(
            "UPDATE broker.securities SET lifecycle_status='REDEEMING',version=version+1 WHERE id=?")
        .param(closeout.security())
        .update();
  }

  public void completed(UUID operation) {
    jdbc.sql(
            "UPDATE broker.chain_operations SET status='COMPLETED',phase='RECONCILE',completed_at=now(),updated_at=now() WHERE id=?")
        .param(operation)
        .update();
  }
}
