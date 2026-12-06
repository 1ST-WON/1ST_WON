package com.woncoin.broker.account.repository;

import com.woncoin.common.mts.InvestorReadiness.Account;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class InvestorReadinessRepository {

  private static final String DEMO_INSTITUTION_CODE = "LOCAL-DEMO-92";
  private static final UUID DEMO_INSTITUTION_ID =
      UUID.fromString("92000000-0000-4000-8000-000000000004");
  private final JdbcClient jdbc;

  public Optional<Account> account(long actor) {
    return jdbc.sql(
            """
            SELECT a.id, a.status, a.subscription_enabled, a.trading_enabled,
                   EXISTS (SELECT 1 FROM broker.account_pins p WHERE p.account_id = a.id) AS pin_registered
            FROM broker.securities_accounts a JOIN broker.investors i ON i.id = a.investor_id
            WHERE i.mts_user_id = :actor
            ORDER BY (a.status = 'CLOSED'), a.id LIMIT 1
            """)
        .param("actor", actor)
        .query(this::mapAccount)
        .optional();
  }

  public Optional<OwnedAccount> ownedAccount(long actor, UUID accountId) {
    return jdbc.sql(
            """
            SELECT a.id, a.status, a.subscription_enabled, a.trading_enabled,
                   EXISTS (SELECT 1 FROM broker.account_pins p WHERE p.account_id = a.id) AS pin_registered,
                   i.id AS investor_id, i.status = 'ACTIVE' AS investor_active
            FROM broker.securities_accounts a JOIN broker.investors i ON i.id = a.investor_id
            WHERE a.id = :accountId AND i.mts_user_id = :actor
            """)
        .param("accountId", accountId)
        .param("actor", actor)
        .query((row, index) ->
            new OwnedAccount(
                mapAccount(row, index),
                row.getObject("investor_id", UUID.class),
                row.getBoolean("investor_active")))
        .optional();
  }

  public Investor lockOrCreateInvestor(long actor) {
    jdbc.sql(
            "INSERT INTO broker.investors (mts_user_id) VALUES (?) ON CONFLICT (mts_user_id) DO NOTHING")
        .param(actor)
        .update();
    return jdbc.sql("SELECT id, status FROM broker.investors WHERE mts_user_id = ? FOR UPDATE")
        .param(actor)
        .query(
            (row, index) -> new Investor(row.getObject("id", UUID.class), row.getString("status")))
        .single();
  }

  public Account open(UUID investorId) {
    jdbc.sql(
            """
            INSERT INTO broker.institutions (id, institution_code) VALUES (?, ?)
            ON CONFLICT (institution_code) DO NOTHING
            """)
        .params(DEMO_INSTITUTION_ID, DEMO_INSTITUTION_CODE)
        .update();
    var account =
        jdbc.sql(
                """
                INSERT INTO broker.securities_accounts (investor_id, institution_id)
                SELECT :investorId, id FROM broker.institutions WHERE institution_code = :code
                RETURNING id, status, subscription_enabled, trading_enabled, FALSE AS pin_registered
                """)
            .param("investorId", investorId)
            .param("code", DEMO_INSTITUTION_CODE)
            .query(this::mapAccount)
            .single();
    jdbc.sql("INSERT INTO broker.cash_balances (account_id) VALUES (?)")
        .param(account.accountId())
        .update();
    return account;
  }

  public void scheduleDemoActivation(UUID accountId, Instant dueAt) {
    jdbc.sql(
            """
            UPDATE broker.securities_accounts SET demo_activation_due_at = :dueAt
            WHERE id = :id AND demo_activation_due_at IS NULL AND status = 'PENDING'
            """)
        .param("id", accountId)
        .param("dueAt", Timestamp.from(dueAt))
        .update();
  }

  public int activateDueDemoAccounts(Instant now) {
    return jdbc.sql(
            """
            WITH due AS MATERIALIZED (
              SELECT a.id AS account_id, i.id AS investor_id
              FROM broker.securities_accounts a
              JOIN broker.investors i ON i.id = a.investor_id
              WHERE a.demo_activation_due_at <= :now AND a.status = 'PENDING'
                AND i.status IN ('PENDING', 'ACTIVE')
              ORDER BY a.demo_activation_due_at, a.id
              LIMIT 100
              FOR UPDATE OF i, a SKIP LOCKED
            ), active_investors AS (
              UPDATE broker.investors i SET status = 'ACTIVE'
              FROM due WHERE i.id = due.investor_id
              RETURNING i.id
            )
            UPDATE broker.securities_accounts a
            SET status = 'ACTIVE', subscription_enabled = true, trading_enabled = true,
                demo_activation_due_at = NULL
            FROM due JOIN active_investors i ON i.id = due.investor_id
            WHERE a.id = due.account_id
            """)
        .param("now", Timestamp.from(now))
        .update();
  }

  public Optional<Disclosure> disclosure(UUID offeringId, Instant now) {
    return jdbc.sql(
            """
            SELECT disclosure_version, subscription_limit,
                   status IN ('PUBLISHED', 'OPEN') AND opens_at <= :now AND closes_at > :now AS accepting
            FROM broker.offerings WHERE id = :id AND published_at IS NOT NULL FOR SHARE
            """)
        .param("id", offeringId)
        .param("now", Timestamp.from(now))
        .query((row, index) ->
            new Disclosure(
                row.getInt("disclosure_version"),
                row.getBigDecimal("subscription_limit").toBigIntegerExact(),
                row.getBoolean("accepting")))
        .optional();
  }

  public UUID acknowledge(UUID accountId, UUID offeringId, int version, Instant now) {
    return jdbc.sql(
            """
            INSERT INTO broker.disclosure_acks (account_id, offering_id, disclosure_version, acknowledged_at)
            VALUES (?, ?, ?, ?) RETURNING id
            """)
        .params(accountId, offeringId, version, Timestamp.from(now))
        .query(UUID.class)
        .single();
  }

  public Optional<TradingTerms> tradingTerms(UUID securityId) {
    return jdbc.sql(
            """
            SELECT fee_rate_bps, lifecycle_status = 'ISSUED' AND trading_status = 'OPEN' AS open
            FROM broker.securities WHERE id = ?
            """)
        .param(securityId)
        .query((row, index) -> new TradingTerms(row.getInt("fee_rate_bps"), row.getBoolean("open")))
        .optional();
  }

  public BigDecimal availableCash(UUID accountId) {
    return jdbc.sql(
            "SELECT confirmed_amount - reserved_amount FROM broker.cash_balances WHERE account_id = ?")
        .param(accountId)
        .query(BigDecimal.class)
        .optional()
        .orElse(BigDecimal.ZERO);
  }

  public BigInteger availableQuantity(UUID accountId, UUID securityId) {
    return jdbc.sql(
            """
            SELECT confirmed_quantity - reserved_quantity FROM broker.positions
            WHERE account_id = ? AND security_id = ?
            """)
        .params(accountId, securityId)
        .query(BigDecimal.class)
        .optional()
        .orElse(BigDecimal.ZERO)
        .toBigIntegerExact();
  }

  private Account mapAccount(ResultSet row, int index) throws SQLException {
    return new Account(
        row.getObject("id", UUID.class),
        row.getString("status"),
        row.getBoolean("subscription_enabled"),
        row.getBoolean("trading_enabled"),
        row.getBoolean("pin_registered"));
  }

  public record Investor(UUID id, String status) {}

  public record OwnedAccount(Account account, UUID investorId, boolean investorActive) {
    public boolean active() {
      return investorActive && "ACTIVE".equals(account.status());
    }
  }

  public record Disclosure(int version, BigInteger limit, boolean accepting) {}

  public record TradingTerms(int feeBps, boolean open) {}
}
