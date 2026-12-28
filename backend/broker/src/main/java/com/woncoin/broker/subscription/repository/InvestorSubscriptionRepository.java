package com.woncoin.broker.subscription.repository;

import com.woncoin.broker.subscription.dto.InvestorSubscriptions.*;
import java.math.BigInteger;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class InvestorSubscriptionRepository {
  private static final String SUBSCRIPTIONS =
      """
      FROM broker.subscriptions s
      JOIN broker.offerings o ON o.id=s.offering_id
      JOIN broker.securities_accounts a ON a.id=s.account_id
      JOIN broker.investors i ON i.id=a.investor_id
      LEFT JOIN LATERAL (
        SELECT l.id,l.allocation_run_id,l.allocated_quantity
        FROM broker.allocation_lines l JOIN broker.allocation_runs r ON r.id=l.allocation_run_id
        WHERE l.subscription_id=s.id AND r.status IN ('CONFIRMED','FAILED')
        ORDER BY r.version DESC,r.id DESC LIMIT 1
      ) l ON true
      LEFT JOIN LATERAL (
        SELECT sum(p.refunded_amount) AS refund,
          CASE WHEN count(distinct p.status)=1 THEN min(p.status) ELSE 'PENDING' END AS status
        FROM broker.subscription_payments p JOIN broker.payment_reconciliation_runs r
          ON r.allocation_run_id=p.allocation_run_id AND r.status IN ('CONFIRMED','FAILED')
        WHERE p.allocation_line_id=l.id AND p.allocation_run_id=l.allocation_run_id
      ) p ON true
      WHERE i.mts_user_id=:actor
      """;
  private static final String FIELDS =
      """
      SELECT s.id,s.offering_id,o.title,s.quantity::text,l.allocated_quantity::text,p.status,p.refund::text,s.status
      """;
  private static final String FILTER =
      """
      AND (CAST(:offering AS uuid) IS NULL OR s.offering_id=:offering)
      AND (CAST(:status AS text) IS NULL OR s.status=:status)
      """;
  private static final String EXTINGUISHMENTS =
      """
      FROM broker.rights_ledger_entries e
      JOIN broker.chain_operations o ON o.id=e.operation_id AND o.operation_type='REDEMPTION'
      JOIN broker.closeouts c ON c.id=o.business_id AND c.security_id=e.security_id
      JOIN broker.securities_accounts a ON a.id=e.account_id
      JOIN broker.investors i ON i.id=a.investor_id
      WHERE i.mts_user_id=:actor AND e.entry_type='BURN' AND o.status='COMPLETED'
        AND c.status='COMPLETED' AND c.ledger_status='APPLIED'
        AND (CAST(:security AS uuid) IS NULL OR e.security_id=:security)
      """;
  private final JdbcClient jdbc;

  public record Offering(
      Instant opens,
      Instant closes,
      BigInteger price,
      BigInteger limit,
      int marginBps,
      int version) {}

  public Optional<UUID> lockInvestor(long actor) {
    return jdbc.sql(
            "SELECT id FROM broker.investors WHERE mts_user_id=? AND status='ACTIVE' FOR UPDATE")
        .param(actor)
        .query(UUID.class)
        .optional();
  }

  public boolean eligible(UUID investor, UUID account) {
    return jdbc.sql(
            """
            SELECT 1 FROM broker.securities_accounts WHERE id=? AND investor_id=? AND status='ACTIVE'
              AND subscription_enabled FOR SHARE
            """)
        .params(account, investor)
        .query(Integer.class)
        .optional()
        .isPresent();
  }

  public Optional<Offering> offering(UUID id) {
    return jdbc.sql(
            """
            SELECT opens_at,closes_at,unit_price,subscription_limit,margin_rate_bps,disclosure_version
            FROM broker.offerings WHERE id=? AND status IN ('PUBLISHED','OPEN')
              AND published_at IS NOT NULL AND opens_at IS NOT NULL AND closes_at IS NOT NULL FOR SHARE
            """)
        .param(id)
        .query((r, i) ->
            new Offering(
                r.getObject(1, OffsetDateTime.class).toInstant(),
                r.getObject(2, OffsetDateTime.class).toInstant(),
                r.getBigDecimal(3).toBigIntegerExact(),
                r.getBigDecimal(4).toBigIntegerExact(),
                r.getInt(5),
                r.getInt(6)))
        .optional();
  }

  public boolean acknowledged(UUID ack, UUID account, UUID offering, int version) {
    return jdbc.sql(
            "SELECT EXISTS (SELECT 1 FROM broker.disclosure_acks WHERE id=? AND account_id=? AND offering_id=? AND disclosure_version=?)")
        .params(ack, account, offering, version)
        .query(Boolean.class)
        .single();
  }

  public boolean hasAcceptedSubscription(UUID investor, UUID offering) {
    return jdbc.sql(
            """
            SELECT EXISTS (
              SELECT 1 FROM broker.subscriptions s JOIN broker.securities_accounts a ON a.id=s.account_id
              WHERE a.investor_id=? AND s.offering_id=?
                AND s.status IN ('RECEIVED','VALID','ALLOCATED','COMPLETED')
            )
            """)
        .params(investor, offering)
        .query(Boolean.class)
        .single();
  }

  public boolean reserve(UUID account, BigInteger margin) {
    return jdbc.sql(
                """
                UPDATE broker.cash_balances SET reserved_amount=reserved_amount+?,version=version+1
                WHERE account_id=? AND confirmed_amount-reserved_amount>=?
                """)
            .params(margin, account, margin)
            .update()
        == 1;
  }

  public UUID insert(UUID offering, Apply apply, BigInteger quantity, BigInteger margin) {
    return jdbc.sql(
            """
            INSERT INTO broker.subscriptions (offering_id,account_id,acknowledgment_id,quantity,required_margin,status)
            VALUES (?,?,?,?,?,'VALID') RETURNING id
            """)
        .params(offering, apply.accountId(), apply.acknowledgmentId(), quantity, margin)
        .query(UUID.class)
        .single();
  }

  public Optional<Subscription> find(long actor, UUID id) {
    return jdbc.sql(FIELDS + SUBSCRIPTIONS + " AND s.id=:id")
        .param("actor", actor)
        .param("id", id)
        .query(InvestorSubscriptionRepository::subscription)
        .optional();
  }

  public Page<Subscription> list(long actor, UUID offering, Status status, int page, int size) {
    var items =
        filters(
                FIELDS
                    + SUBSCRIPTIONS
                    + FILTER
                    + " ORDER BY s.received_at DESC,s.id LIMIT :size OFFSET :offset",
                actor,
                offering,
                status)
            .param("size", size)
            .param("offset", (long) page * size)
            .query(InvestorSubscriptionRepository::subscription)
            .list();
    long count =
        filters("SELECT count(*) " + SUBSCRIPTIONS + FILTER, actor, offering, status)
            .query(Long.class)
            .single();
    return new Page<>(items, page, size, count);
  }

  private JdbcClient.StatementSpec filters(String sql, long actor, UUID offering, Status status) {
    return jdbc.sql(sql)
        .param("actor", actor)
        .param("offering", offering)
        .param("status", status == null ? null : status.name());
  }

  public Page<Extinguishment> extinguishments(long actor, UUID security, int page, int size) {
    String totals =
        "SELECT e.security_id,(-sum(e.signed_quantity))::text,c.completed_at,c.status "
            + EXTINGUISHMENTS
            + " GROUP BY e.security_id,c.id,c.completed_at,c.status";
    var items =
        jdbc.sql(totals + " ORDER BY c.completed_at DESC,e.security_id LIMIT :size OFFSET :offset")
            .param("actor", actor)
            .param("security", security)
            .param("size", size)
            .param("offset", (long) page * size)
            .query((r, i) ->
                new Extinguishment(
                    r.getObject(1, UUID.class),
                    r.getString(2),
                    r.getObject(3, OffsetDateTime.class).toInstant(),
                    r.getString(4)))
            .list();
    long count =
        jdbc.sql("SELECT count(*) FROM (" + totals + ") grouped")
            .param("actor", actor)
            .param("security", security)
            .query(Long.class)
            .single();
    return new Page<>(items, page, size, count);
  }

  private static Subscription subscription(java.sql.ResultSet row, int index)
      throws java.sql.SQLException {
    return new Subscription(
        row.getObject(1, UUID.class),
        row.getObject(2, UUID.class),
        row.getString(3),
        row.getString(4),
        row.getString(5),
        row.getString(6),
        row.getString(7),
        row.getString(8));
  }
}
