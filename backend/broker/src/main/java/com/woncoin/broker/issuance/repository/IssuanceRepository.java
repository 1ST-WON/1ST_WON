package com.woncoin.broker.issuance.repository;

import java.math.BigInteger;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class IssuanceRepository {
  private final JdbcClient jdbc;

  public record Issuance(
      UUID id,
      UUID security,
      String hash,
      BigInteger total,
      String phase,
      String ledger,
      String status) {}

  public record Conditions(
      BigInteger target, BigInteger allocated, BigInteger paid, BigInteger approved) {}

  public record Line(UUID account, String wallet, BigInteger quantity) {}

  public record Attempt(UUID operation, UUID attempt, String hash, String block, long height) {}

  public Optional<String> lockSecurity(UUID security) {
    return jdbc.sql("SELECT lifecycle_status FROM broker.securities WHERE id=? FOR UPDATE")
        .param(security)
        .query(String.class)
        .optional();
  }

  public boolean exists(UUID security) {
    return jdbc.sql("SELECT EXISTS(SELECT 1 FROM broker.initial_issuances WHERE security_id=?)")
        .param(security)
        .query(Boolean.class)
        .single();
  }

  public Optional<Conditions> conditions(UUID security, UUID registration, UUID run) {
    return jdbc.sql(
            """
              SELECT o.target_quantity,a.allocated_total,p.valid_paid_quantity,e.approved_quantity
              FROM broker.securities s JOIN broker.offerings o ON o.id=s.offering_id
              JOIN broker.allocation_runs a ON a.offering_id=o.id
              JOIN broker.electronic_registrations e ON e.allocation_run_id=a.id
              JOIN broker.payment_reconciliation_runs p ON p.id=e.payment_reconciliation_id
              WHERE s.id=? AND e.id=? AND a.id=? AND e.status='APPROVED'
                AND a.status='CONFIRMED' AND p.status='CONFIRMED'
            AND NOT EXISTS (
              SELECT 1 FROM broker.allocation_lines l
              WHERE l.allocation_run_id=a.id AND l.allocated_quantity>0 AND (
                (SELECT count(*) FROM broker.subscription_payments sp
                  WHERE sp.allocation_line_id=l.id AND sp.allocation_run_id=a.id
                    AND sp.status IN ('PAID','PARTIALLY_REFUNDED')) <> 1
                OR NOT EXISTS (SELECT 1 FROM broker.subscription_payments sp
                  WHERE sp.allocation_line_id=l.id AND sp.allocation_run_id=a.id
                    AND sp.valid_paid_quantity=l.allocated_quantity
                    AND sp.status IN ('PAID','PARTIALLY_REFUNDED'))
              )
            )
            """)
        .params(security, registration, run)
        .query((r, i) ->
            new Conditions(
                r.getBigDecimal(1).toBigIntegerExact(),
                r.getBigDecimal(2).toBigIntegerExact(),
                r.getBigDecimal(3).toBigIntegerExact(),
                r.getBigDecimal(4) == null ? null : r.getBigDecimal(4).toBigIntegerExact()))
        .optional();
  }

  public List<Line> allocations(UUID run) {
    return jdbc.sql(
            """
            SELECT s.account_id,w.wallet_address,sum(p.valid_paid_quantity)
            FROM broker.allocation_lines a JOIN broker.subscriptions s ON s.id=a.subscription_id
            JOIN broker.allocation_runs ar ON ar.id=a.allocation_run_id AND ar.offering_id=s.offering_id
            JOIN broker.subscription_payments p ON p.allocation_line_id=a.id
              AND p.valid_paid_quantity=a.allocated_quantity AND p.status IN ('PAID','PARTIALLY_REFUNDED')
            JOIN broker.wallet_bindings w ON w.account_id=s.account_id AND w.chain_id=11155111 AND w.status='ACTIVE'
            WHERE a.allocation_run_id=? AND a.allocated_quantity>0
            GROUP BY s.account_id,w.wallet_address ORDER BY w.wallet_address
            """)
        .param(run)
        .query((r, i) ->
            new Line(
                r.getObject(1, UUID.class), r.getString(2), r.getBigDecimal(3).toBigIntegerExact()))
        .list();
  }

  public Optional<String> contract(UUID security, String type) {
    return jdbc.sql(
            """
            SELECT contract_address FROM broker.contract_registrations WHERE security_id=? AND chain_id=11155111
              AND lower(replace(contract_type,'_',''))=lower(?) AND status='VERIFIED'
            """)
        .params(security, type)
        .query(String.class)
        .optional();
  }

  public UUID create(
      UUID security, UUID registration, UUID run, String hash, BigInteger total, List<Line> lines) {
    var id =
        jdbc.sql(
                """
                INSERT INTO broker.initial_issuances(security_id,registration_id,allocation_run_id,manifest_hash,approved_total,status,phase)
                VALUES (?,?,?,?,?,'WAITING_APPROVAL','OWNER_APPROVAL') RETURNING id
                """)
            .params(security, registration, run, hash, total)
            .query(UUID.class)
            .single();
    for (var line : lines) {
      jdbc.sql(
              "INSERT INTO broker.issuance_manifest_lines(issuance_id,account_id,wallet_address,quantity) VALUES (?,?,?,?)")
          .params(id, line.account(), line.wallet(), line.quantity())
          .update();
    }
    return id;
  }

  public Optional<Issuance> find(UUID id) {
    return jdbc.sql("SELECT * FROM broker.initial_issuances WHERE id=?")
        .param(id)
        .query((r, i) ->
            new Issuance(
                id,
                r.getObject("security_id", UUID.class),
                r.getString("manifest_hash"),
                r.getBigDecimal("approved_total").toBigIntegerExact(),
                r.getString("phase"),
                r.getString("ledger_status"),
                r.getString("status")))
        .optional();
  }

  public List<Line> lines(UUID id) {
    return jdbc.sql(
            "SELECT account_id,wallet_address,quantity FROM broker.issuance_manifest_lines WHERE issuance_id=? ORDER BY wallet_address")
        .param(id)
        .query((r, i) ->
            new Line(
                r.getObject(1, UUID.class), r.getString(2), r.getBigDecimal(3).toBigIntegerExact()))
        .list();
  }

  public List<UUID> operations(UUID id) {
    return jdbc.sql(
            "SELECT id FROM broker.chain_operations WHERE operation_type='ISSUANCE' AND business_id=?")
        .param(id)
        .query(UUID.class)
        .list();
  }

  public String phase(UUID operation) {
    return jdbc.sql("SELECT phase FROM broker.chain_operations WHERE id=?")
        .param(operation)
        .query(String.class)
        .single();
  }

  public void approved(
      Issuance issuance, UUID operation, String signer, String hash, String block) {
    jdbc.sql(
            """
            INSERT INTO broker.owner_approvals(operation_id,manifest_hash,signer_address,tx_hash,status,verified_block_hash,verified_at)
            VALUES (?,?,?,?,'VERIFIED',?,now())
            """)
        .params(operation, issuance.hash(), signer, hash, block)
        .update();
    jdbc.sql("UPDATE broker.initial_issuances SET status='PROCESSING',phase='UNPAUSE' WHERE id=?")
        .param(issuance.id())
        .update();
    jdbc.sql("UPDATE broker.securities SET lifecycle_status='ISSUING',version=version+1 WHERE id=?")
        .param(issuance.security())
        .update();
  }

  public List<UUID> pendingReconciliation() {
    return jdbc.sql(
            """
            SELECT business_id FROM broker.chain_operations
            WHERE operation_type='ISSUANCE' AND status='RECONCILING' ORDER BY updated_at,id
            """)
        .query(UUID.class)
        .list();
  }

  public Optional<Attempt> finalized(UUID id) {
    return jdbc.sql(
            """
            SELECT o.id,a.id,a.tx_hash,a.block_hash,a.block_number FROM broker.chain_operations o
            JOIN broker.chain_operation_steps s ON s.operation_id=o.id AND s.step_type='ISSUE'
            JOIN broker.chain_attempts a ON a.step_id=s.id AND a.submission_status='FINALIZED' AND a.receipt_status=1
            WHERE o.operation_type='ISSUANCE' AND o.business_id=? AND o.status='RECONCILING'
            """)
        .param(id)
        .query((r, i) ->
            new Attempt(
                r.getObject(1, UUID.class),
                r.getObject(2, UUID.class),
                r.getString(3),
                r.getString(4),
                r.getLong(5)))
        .optional();
  }
}
