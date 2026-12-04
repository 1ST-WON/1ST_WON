package com.woncoin.broker.blockchain.repository;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class ChainControlRepository {

  private final JdbcClient jdbc;

  public Optional<String> contract(UUID security, long chain, String type) {
    return jdbc.sql(
            """
            SELECT contract_address FROM broker.contract_registrations
            WHERE security_id=? AND chain_id=? AND contract_type=? AND status='VERIFIED'
            """)
        .params(security, chain, type)
        .query(String.class)
        .optional();
  }

  public Optional<String> wallet(UUID account, long chain) {
    return jdbc.sql(
            """
            SELECT wallet_address FROM broker.wallet_bindings
            WHERE account_id=? AND chain_id=? AND status='ACTIVE' AND valid_to IS NULL AND valid_from<=now()
            """)
        .params(account, chain)
        .query(String.class)
        .optional();
  }

  public Optional<Identity> identity(UUID security, UUID account, long chain) {
    return jdbc.sql(
            """
            SELECT r.id,r.verification_record_id,b.wallet_address,r.identity_address
            FROM broker.identity_registrations r JOIN broker.wallet_bindings b ON b.id=r.wallet_binding_id
            WHERE r.security_id=? AND b.account_id=? AND b.chain_id=? AND b.status='ACTIVE' AND b.valid_from<=now()
            """)
        .params(security, account, chain)
        .query((r, i) ->
            new Identity(
                r.getObject(1, UUID.class),
                r.getObject(2, UUID.class),
                r.getString(3),
                r.getString(4)))
        .optional();
  }

  public Optional<UUID> identityAccount(UUID registration) {
    return jdbc.sql(
            """
            SELECT b.account_id FROM broker.identity_registrations r
            JOIN broker.wallet_bindings b ON b.id=r.wallet_binding_id WHERE r.id=?
            """)
        .param(registration)
        .query(UUID.class)
        .optional();
  }

  public void recordClaim(UUID registration, String identity, String issuer) {
    jdbc.sql("UPDATE broker.identity_registrations SET identity_address=? WHERE id=?")
        .params(identity, registration)
        .update();
    jdbc.sql(
            """
            INSERT INTO broker.claim_registrations(identity_registration_id,claim_topic,claim_issuer_address)
            VALUES (?,1,?)
            """)
        .params(registration, issuer)
        .update();
  }

  public void addRestriction(
      UUID action,
      UUID security,
      UUID account,
      UUID operation,
      String type,
      BigInteger quantity,
      long actor,
      String reason) {
    jdbc.sql(
            """
            INSERT INTO broker.token_restriction_actions
              (id,security_id,account_id,operation_id,restriction_type,quantity,requested_by,reason,status)
            VALUES (?,?,?,?,?,?,?,?,'ON_HOLD')
            """)
        .params(
            action,
            security,
            account,
            operation,
            type,
            quantity == null ? null : new BigDecimal(quantity),
            actor,
            reason)
        .update();
  }

  public Optional<Action> action(UUID id, boolean trading) {
    String sql =
        trading
            ? "SELECT security_id,operation_id,control_type,NULL::uuid,NULL::numeric FROM broker.trading_control_actions WHERE id=?"
            : "SELECT security_id,operation_id,restriction_type,account_id,quantity FROM broker.token_restriction_actions WHERE id=?";
    return jdbc.sql(sql)
        .param(id)
        .query((r, i) ->
            new Action(
                r.getObject(1, UUID.class),
                r.getObject(2, UUID.class),
                r.getString(3),
                r.getObject(4, UUID.class),
                r.getBigDecimal(5) == null ? null : r.getBigDecimal(5).toBigIntegerExact()))
        .optional();
  }

  public Optional<Work> work(UUID operation, boolean lock) {
    return jdbc.sql(
            """
            SELECT o.id,o.security_id,o.business_id,o.operation_type,o.status,o.work_key,a.tx_hash,a.block_hash
            FROM broker.chain_operations o
            LEFT JOIN LATERAL (
              SELECT tx_hash,block_hash FROM broker.chain_attempts WHERE operation_id=o.id
              ORDER BY signed_at DESC NULLS LAST LIMIT 1
            ) a ON true WHERE o.id=?
            """
                + (lock ? " FOR UPDATE OF o" : ""))
        .param(operation)
        .query((r, i) ->
            new Work(
                r.getObject(1, UUID.class),
                r.getObject(2, UUID.class),
                r.getObject(3, UUID.class),
                r.getString(4),
                r.getString(5),
                r.getString(6),
                r.getString(7),
                r.getString(8)))
        .optional();
  }

  public Optional<UUID> operation(UUID security, UUID business, String type) {
    return jdbc.sql(
            """
            SELECT id FROM broker.chain_operations WHERE security_id=? AND business_id=? AND operation_type=?
            """)
        .params(security, business, type)
        .query(UUID.class)
        .optional();
  }

  public boolean hasPendingResumption(UUID security) {
    return jdbc.sql(
            """
            SELECT EXISTS (SELECT 1 FROM broker.chain_operations
            WHERE security_id=? AND operation_type='TRADING_RESUMPTION'
              AND status NOT IN ('COMPLETED','FAILED'))
            """)
        .param(security)
        .query(Boolean.class)
        .single();
  }

  public boolean hasActiveTradingAction(UUID security) {
    return jdbc.sql(
            """
            SELECT EXISTS (SELECT 1 FROM broker.trading_control_actions a
              JOIN broker.chain_operations o ON o.id=a.operation_id
              WHERE a.security_id=? AND o.status NOT IN ('COMPLETED','FAILED'))
            """)
        .param(security)
        .query(Boolean.class)
        .single();
  }

  public void activate(UUID operation, String phase) {
    jdbc.sql(
            """
            UPDATE broker.chain_operation_steps SET sequence=1,step_type=?,status='PENDING'
            WHERE operation_id=? AND status='ON_HOLD' AND sequence=0
            """)
        .params(phase, operation)
        .update();
    jdbc.sql(
            """
            UPDATE broker.chain_operations SET phase=?,status='PENDING',updated_at=now()
            WHERE id=? AND status='ON_HOLD'
            """)
        .params(phase, operation)
        .update();
  }

  public List<Held> heldForDispatch() {
    return jdbc.sql(
            """
            SELECT o.security_id,b.account_id,r.verification_record_id,NULL::uuid
            FROM broker.chain_operations o
            JOIN broker.identity_registrations r ON r.id=o.business_id
            JOIN broker.wallet_bindings b ON b.id=r.wallet_binding_id
            WHERE o.operation_type='IDENTITY_REGISTRATION' AND o.status='ON_HOLD'
            UNION ALL
            SELECT o.security_id,NULL::uuid,NULL::uuid,a.id
            FROM broker.chain_operations o JOIN broker.trading_control_actions a ON a.operation_id=o.id
            WHERE o.operation_type='TRADING_SUSPENSION' AND o.status='ON_HOLD'
            """)
        .query((r, i) ->
            new Held(
                r.getObject(1, UUID.class),
                r.getObject(2, UUID.class),
                r.getObject(3, UUID.class),
                r.getObject(4, UUID.class)))
        .list();
  }

  public List<UUID> finishedDispatches() {
    return jdbc.sql(
            """
            SELECT o.id FROM broker.chain_operations o
            WHERE o.operation_type IN ('IDENTITY_REGISTRATION','TRANSFER_RESTRICTION','TRADING_SUSPENSION','TRADING_RESUMPTION')
            AND (o.status='RECONCILING' OR (o.status='FAILED' AND o.completed_at IS NULL))
            ORDER BY o.updated_at,o.id
            """)
        .query(UUID.class)
        .list();
  }

  public void finishIdentity(UUID registration, String block, boolean verified, boolean failed) {
    String status = failed ? "FAILED" : verified ? "VERIFIED" : "REGISTERED";
    jdbc.sql(
            """
            UPDATE broker.identity_registrations SET status=?,verified_block_hash=?,
              registered_at=CASE WHEN ? THEN NULL ELSE now() END,
              verified_at=CASE WHEN ? THEN now() ELSE NULL END WHERE id=?
            """)
        .params(status, block, failed, verified, registration)
        .update();
    jdbc.sql(
            """
            UPDATE broker.claim_registrations SET status=? WHERE identity_registration_id=?
            """)
        .params(verified ? "VERIFIED" : "FAILED", registration)
        .update();
  }

  public void updateAction(UUID action, boolean trading, String status) {
    String sql =
        trading
            ? "UPDATE broker.trading_control_actions SET status=? WHERE id=?"
            : "UPDATE broker.token_restriction_actions SET status=? WHERE id=?";
    jdbc.sql(sql).params(status, action).update();
  }

  public void recordEvent(
      UUID operation,
      String txHash,
      int logIndex,
      String emitter,
      String signature,
      String payload) {
    jdbc.sql(
            """
            INSERT INTO broker.chain_events(attempt_id,chain_id,tx_hash,log_index,emitter_address,
              event_signature,block_hash,block_number,decoded_payload,status)
            SELECT id,chain_id,tx_hash,?,?,?,block_hash,block_number,CAST(? AS jsonb),'FINALIZED'
            FROM broker.chain_attempts WHERE operation_id=? AND tx_hash=? AND submission_status='FINALIZED'
            ON CONFLICT (chain_id,tx_hash,log_index) DO NOTHING
            """)
        .params(logIndex, emitter, signature, payload, operation, txHash)
        .update();
  }

  public void finish(UUID operation, boolean failed) {
    jdbc.sql(
            """
            UPDATE broker.chain_operations SET status=?,completed_at=now(),updated_at=now() WHERE id=?
            """)
        .params(failed ? "FAILED" : "COMPLETED", operation)
        .update();
  }

  public record Held(UUID security, UUID account, UUID verification, UUID action) {}

  public record Identity(UUID id, UUID verification, String wallet, String address) {}

  public record Action(
      UUID security, UUID operation, String type, UUID account, BigInteger quantity) {}

  public record Work(
      UUID id,
      UUID security,
      UUID business,
      String type,
      String status,
      String key,
      String hash,
      String block) {}
}
