package com.woncoin.broker.account.repository;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class AccountPinRepository {

  private final JdbcClient jdbc;

  public Optional<Owner> lockAccount(long actor, UUID accountId) {
    return jdbc.sql(
            """
            SELECT a.status, i.status IN ('PENDING', 'ACTIVE') AS investor_eligible
            FROM broker.securities_accounts a
            JOIN broker.investors i ON i.id = a.investor_id
            WHERE a.id = :account AND i.mts_user_id = :actor
            FOR UPDATE OF a
            """)
        .param("actor", actor)
        .param("account", accountId)
        .query(
            (row, index) -> new Owner(row.getString("status"), row.getBoolean("investor_eligible")))
        .optional();
  }

  public Optional<State> find(UUID accountId) {
    return jdbc.sql(
            "SELECT pin_hash, failed_attempts, locked_until FROM broker.account_pins WHERE account_id = ?")
        .param(accountId)
        .query((row, index) ->
            new State(
                row.getString("pin_hash"),
                row.getInt("failed_attempts"),
                row.getObject("locked_until", java.time.OffsetDateTime.class)))
        .optional();
  }

  public void insert(UUID accountId, String hash) {
    jdbc.sql("INSERT INTO broker.account_pins (account_id, pin_hash) VALUES (?, ?)")
        .params(accountId, hash)
        .update();
  }

  public void attempts(UUID accountId, int attempts, Instant lockedUntil) {
    jdbc.sql(
            """
            UPDATE broker.account_pins
            SET failed_attempts = :attempts, locked_until = :lockedUntil
            WHERE account_id = :account
            """)
        .param("account", accountId)
        .param("attempts", attempts)
        .param("lockedUntil", lockedUntil == null ? null : Timestamp.from(lockedUntil))
        .update();
  }

  public record Owner(String status, boolean investorEligible) {}

  public record State(String hash, int failures, java.time.OffsetDateTime lockedUntil) {
    @Override
    public String toString() {
      return "AccountPinRepository.State[hash=****]";
    }
  }
}
