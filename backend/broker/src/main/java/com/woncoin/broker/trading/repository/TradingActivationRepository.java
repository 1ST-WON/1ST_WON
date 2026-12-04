package com.woncoin.broker.trading.repository;

import com.woncoin.broker.trading.dto.TradingActivation.Response;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class TradingActivationRepository {

  private final JdbcClient jdbc;

  public Optional<SecurityState> lockSecurity(UUID id) {
    return security(id, true);
  }

  public Optional<SecurityState> findSecurity(UUID id) {
    return security(id, false);
  }

  private Optional<SecurityState> security(UUID id, boolean lock) {
    return jdbc.sql(
            """
            SELECT lifecycle_status, trading_status, version FROM broker.securities
            WHERE id = :id
            """
                + (lock ? " FOR UPDATE" : ""))
        .param("id", id)
        .query((row, index) ->
            new SecurityState(
                row.getString("lifecycle_status"),
                row.getString("trading_status"),
                row.getLong("version")))
        .optional();
  }

  public boolean isIssuanceReconciled(UUID id) {
    return jdbc.sql(
            """
            SELECT EXISTS (SELECT 1 FROM broker.initial_issuances
                           WHERE security_id = :id AND status = 'COMPLETED'
                             AND ledger_status = 'APPLIED' AND reconciled_at IS NOT NULL)
            """)
        .param("id", id)
        .query(Boolean.class)
        .single();
  }

  public Response open(UUID id, Instant now) {
    return jdbc.sql(
            """
            UPDATE broker.securities
            SET trading_status = 'OPEN', version = version + 1, trading_opened_at = :now
            WHERE id = :id RETURNING id, trading_status, trading_opened_at
            """)
        .param("id", id)
        .param("now", now.atOffset(ZoneOffset.UTC))
        .query((row, index) ->
            new Response(
                row.getObject("id", UUID.class),
                row.getString("trading_status"),
                row.getObject("trading_opened_at", OffsetDateTime.class).toInstant()))
        .single();
  }

  public record SecurityState(String lifecycleStatus, String tradingStatus, long version) {}

  public void resume(UUID id) {
    jdbc.sql(
            """
            UPDATE broker.securities SET trading_status='OPEN', version=version+1
            WHERE id=? AND lifecycle_status='ISSUED' AND trading_status='SUSPENDED'
            """)
        .param(id)
        .update();
  }

  public void suspend(UUID id) {
    jdbc.sql(
            """
            UPDATE broker.securities SET trading_status = 'SUSPENDED', version = version + 1
            WHERE id = ?
            """)
        .param(id)
        .update();
  }
}
