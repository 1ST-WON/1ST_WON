package com.woncoin.broker.blockchain.repository;

import com.woncoin.broker.blockchain.dto.SecurityControls.Details;
import com.woncoin.broker.blockchain.dto.SecurityControls.IdentityRegistration;
import com.woncoin.broker.blockchain.dto.SecurityControls.IdentityRegistrationFilter;
import com.woncoin.broker.blockchain.dto.SecurityControls.IdentityRegistrationPage;
import com.woncoin.broker.blockchain.dto.SecurityControls.IdentityStatus;
import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class SecurityControlsRepository {

  private final JdbcClient jdbc;

  public IdentityRegistrationPage findIdentityRegistrations(
      UUID securityId, IdentityRegistrationFilter filter) {
    String status = filter.status() == null ? null : filter.status().name();
    String where =
        " WHERE r.security_id = :id AND (CAST(:status AS TEXT) IS NULL OR r.status = :status)";
    long count =
        jdbc.sql("SELECT count(*) FROM broker.identity_registrations r" + where)
            .param("id", securityId)
            .param("status", status, Types.VARCHAR)
            .query(Long.class)
            .single();
    var items =
        jdbc.sql(
                """
                SELECT b.account_id, r.status, r.verified_at
                FROM broker.identity_registrations r
                JOIN broker.wallet_bindings b ON b.id = r.wallet_binding_id
                """
                    + where
                    + " ORDER BY b.account_id, r.id LIMIT :size OFFSET :offset")
            .param("id", securityId)
            .param("status", status, Types.VARCHAR)
            .param("size", filter.size())
            .param("offset", (long) filter.page() * filter.size())
            .query((row, index) -> {
              OffsetDateTime verifiedAt = row.getObject("verified_at", OffsetDateTime.class);
              return new IdentityRegistration(
                  row.getObject("account_id", UUID.class),
                  IdentityStatus.valueOf(row.getString("status")),
                  verifiedAt == null ? null : verifiedAt.toInstant());
            })
            .list();
    return new IdentityRegistrationPage(List.copyOf(items), filter.page(), filter.size(), count);
  }

  public Optional<Account> lockIdentityAccount(UUID accountId) {
    return jdbc.sql(
            """
            SELECT a.investor_id, a.status = 'ACTIVE' AND i.status <> 'SUSPENDED' AS eligible
            FROM broker.securities_accounts a JOIN broker.investors i ON i.id = a.investor_id
            WHERE a.id = ? FOR SHARE OF a, i
            """)
        .param(accountId)
        .query((row, index) ->
            new Account(row.getObject("investor_id", UUID.class), row.getBoolean("eligible")))
        .optional();
  }

  public boolean hasValidIdentityVerification(UUID recordId, UUID investorId, Instant now) {
    return jdbc.sql(
            """
            SELECT id FROM broker.investor_verifications
            WHERE id = ? AND investor_id = ? AND verification_type = 'IDENTITY'
              AND status = 'VERIFIED' AND verified_at <= ?
              AND (expires_at IS NULL OR expires_at > ?)
            FOR SHARE
            """)
        .params(recordId, investorId, now.atOffset(ZoneOffset.UTC), now.atOffset(ZoneOffset.UTC))
        .query(UUID.class)
        .optional()
        .isPresent();
  }

  public Optional<UUID> lockActiveBinding(UUID accountId, long chainId, Instant now) {
    return jdbc.sql(
            """
            SELECT id FROM broker.wallet_bindings
            WHERE account_id = ? AND chain_id = ? AND status = 'ACTIVE'
              AND valid_to IS NULL AND valid_from <= ?
            FOR SHARE
            """)
        .params(accountId, chainId, OffsetDateTime.ofInstant(now, ZoneOffset.UTC))
        .query(UUID.class)
        .optional();
  }

  public Optional<UUID> createIdentityRegistration(UUID securityId, UUID bindingId, UUID recordId) {
    return jdbc.sql(
            """
            INSERT INTO broker.identity_registrations (security_id, wallet_binding_id, verification_record_id)
            VALUES (?, ?, ?) ON CONFLICT (security_id, wallet_binding_id) DO NOTHING RETURNING id
            """)
        .params(securityId, bindingId, recordId)
        .query(UUID.class)
        .optional();
  }

  public UUID createHeldOperation(
      UUID securityId,
      long chainId,
      UUID businessId,
      OperationType type,
      String workKey,
      String payloadHash) {
    UUID operationId =
        jdbc.sql(
                """
                INSERT INTO broker.chain_operations
                  (security_id, chain_id, business_id, operation_type, phase, work_key, payload_hash, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'ON_HOLD') RETURNING id
                """)
            .params(securityId, chainId, businessId, type.name(), type.phase, workKey, payloadHash)
            .query(UUID.class)
            .single();
    jdbc.sql(
            """
            INSERT INTO broker.chain_operation_steps (operation_id, step_type, sequence, status)
            VALUES (?, ?, 0, 'ON_HOLD')
            """)
        .params(operationId, type.phase)
        .update();
    return operationId;
  }

  public void createTradingAction(
      UUID actionId, UUID securityId, UUID operationId, long actor, String reason, String type) {
    jdbc.sql(
            """
            INSERT INTO broker.trading_control_actions
              (id, security_id, operation_id, requested_by, reason, control_type, status)
            VALUES (?, ?, ?, ?, ?, ?, 'ON_HOLD')
            """)
        .params(actionId, securityId, operationId, actor, reason, type)
        .update();
  }

  public Optional<Details> findOperation(UUID securityId, UUID operationId) {
    return jdbc.sql(
            """
            SELECT o.status, o.phase, s.trading_status
            FROM broker.chain_operations o JOIN broker.securities s ON s.id = o.security_id
            WHERE o.security_id = ? AND o.id = ?
              AND o.operation_type IN ('IDENTITY_REGISTRATION', 'TRADING_SUSPENSION', 'TRADING_RESUMPTION', 'TRANSFER_RESTRICTION')
            """)
        .params(securityId, operationId)
        .query((row, index) ->
            new Details(operationId, row.getString(1), row.getString(2), row.getString(3)))
        .optional();
  }

  public record Account(UUID investorId, boolean eligible) {}

  public enum OperationType {
    IDENTITY_REGISTRATION("REGISTER"),
    TRADING_SUSPENSION("PAUSE"),
    TRADING_RESUMPTION("RESUME_TRADING"),
    TRANSFER_RESTRICTION("RESTRICT");

    private final String phase;

    OperationType(String phase) {
      this.phase = phase;
    }
  }
}
