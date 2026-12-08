package com.woncoin.broker.distribution.repository;

import com.woncoin.broker.distribution.dto.DistributionPayments.Confirmed;
import com.woncoin.broker.distribution.dto.DistributionPayments.Counts;
import com.woncoin.broker.distribution.dto.DistributionPayments.Filter;
import com.woncoin.broker.distribution.dto.DistributionPayments.Line;
import com.woncoin.broker.distribution.dto.DistributionPayments.LineStatus;
import com.woncoin.broker.distribution.dto.DistributionPayments.Requested;
import com.woncoin.broker.distribution.dto.DistributionPayments.RoundStatus;
import java.math.BigInteger;
import java.sql.ResultSet;
import java.sql.SQLException;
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
public class DistributionPaymentRepository {
  private static final String JOIN =
      """
      FROM broker.distribution_rounds d
      JOIN broker.securities s ON s.id=d.security_id
      JOIN broker.offerings o ON o.id=s.offering_id
      JOIN broker.issuance_applications a ON a.id=o.application_id
      JOIN broker.project_reviews r ON r.id=a.review_id
      """;
  private static final String ROWS =
      """
      SELECT d.id, d.security_id, r.company_id, o.title, d.status, d.version,
             d.record_at, d.confirmed_at, d.completed_at, d.distributable_amount,
             p.id AS request_id, p.requested_at,
             l.recipients, l.holders, l.quantity, l.payable, l.paid
      """
          + JOIN
          + """
          LEFT JOIN broker.payout_requests p ON p.round_id=d.id
          JOIN LATERAL (
            SELECT count(*) FILTER (WHERE line.payable_amount > 0) AS recipients,
                   count(*) AS holders, coalesce(sum(line.eligible_quantity),0) AS quantity,
                   coalesce(sum(line.payable_amount),0) AS payable,
                   coalesce(sum(payment.paid_amount),0) AS paid
            FROM broker.distribution_lines line
            LEFT JOIN broker.distribution_payments payment
              ON payment.line_id=line.id AND payment.status='PAID'
            WHERE line.round_id=d.id
          ) l ON true
          """;
  private static final String FILTER =
      """
      WHERE (CAST(:product AS text) IS NULL OR strpos(lower(o.title), lower(:product)) > 0)
        AND (CAST(:date AS date) IS NULL OR (d.confirmed_at AT TIME ZONE 'Asia/Seoul')::date=:date)
        AND (:allCompanies OR r.company_id IN (:companies))
      """;

  private final JdbcClient jdbc;

  public record Locked(RoundStatus status, long version, UUID project, UUID company) {}

  public record Data(
      UUID id,
      UUID securityId,
      UUID companyId,
      String title,
      RoundStatus status,
      long version,
      Instant recordAt,
      Instant confirmedAt,
      Instant completedAt,
      BigInteger amount,
      UUID requestId,
      Instant requestedAt,
      long recipients,
      long holders,
      BigInteger quantity,
      BigInteger payable,
      BigInteger paid) {}

  public Optional<Locked> lock(UUID id) {
    return jdbc.sql(
            "SELECT d.status,d.version,r.external_project_id,r.company_id "
                + JOIN
                + " WHERE d.id=:id FOR UPDATE OF d")
        .param("id", id)
        .query((r, i) ->
            new Locked(
                RoundStatus.valueOf(r.getString(1)),
                r.getLong(2),
                r.getObject(3, UUID.class),
                r.getObject(4, UUID.class)))
        .optional();
  }

  public Confirmed confirm(UUID id, Instant at) {
    return jdbc.sql(
            """
            UPDATE broker.distribution_rounds SET status='CONFIRMED', version=version+1, confirmed_at=:at
            WHERE id=:id RETURNING version
            """)
        .param("id", id)
        .param("at", utc(at))
        .query((r, i) -> new Confirmed(id, RoundStatus.CONFIRMED, r.getLong(1), at))
        .single();
  }

  public boolean receive(Requested request, Instant at) {
    return jdbc.sql(
                """
                INSERT INTO broker.payout_requests(id, round_id, requested_by, requested_at)
                VALUES (:id, :round, :company, :at) ON CONFLICT DO NOTHING
                """)
            .param("id", request.payoutRequestId())
            .param("round", request.roundId())
            .param("company", request.requestedBy())
            .param("at", utc(at))
            .update()
        == 1;
  }

  public boolean requestMatches(UUID round, UUID request, UUID company, String status) {
    return jdbc.sql(
            """
            SELECT EXISTS (SELECT 1 FROM broker.payout_requests
              WHERE id=:id AND round_id=:round AND requested_by=:company AND status=:status)
            """)
        .param("id", request)
        .param("round", round)
        .param("company", company)
        .param("status", status)
        .query(Boolean.class)
        .single();
  }

  public boolean payable(UUID id) {
    return jdbc.sql(
            """
            SELECT EXISTS (SELECT 1 FROM broker.distribution_lines
                WHERE round_id=:id AND status='PENDING' AND payable_amount>0)
              AND NOT EXISTS (SELECT 1 FROM broker.distribution_lines
                WHERE round_id=:id AND NOT (
                  (status='PENDING' AND payable_amount>0) OR (status='ZERO_AMOUNT' AND payable_amount=0)
                ))
            """)
        .param("id", id)
        .query(Boolean.class)
        .single();
  }

  public void pay(UUID id, UUID request, Instant at) {
    jdbc.sql(
            """
            INSERT INTO broker.distribution_payments(line_id, mock_payment_reference, paid_amount, status)
            SELECT id, 'MOCK-' || id::text, payable_amount, 'PAID'
            FROM broker.distribution_lines WHERE round_id=:id AND status='PENDING' AND payable_amount>0
            """)
        .param("id", id)
        .update();
    jdbc.sql(
            """
            UPDATE broker.distribution_lines SET status='PAID'
            WHERE round_id=:id AND status='PENDING' AND payable_amount>0
            """)
        .param("id", id)
        .update();
    jdbc.sql("UPDATE broker.payout_requests SET status='COMPLETED' WHERE id=:id")
        .param("id", request)
        .update();
    jdbc.sql(
            """
            UPDATE broker.distribution_rounds SET status='COMPLETED', version=version+1, completed_at=:at
            WHERE id=:id
            """)
        .param("id", id)
        .param("at", utc(at))
        .update();
  }

  public int creditCash(UUID round) {
    return jdbc.sql(
            """
            WITH credited AS (
              INSERT INTO broker.cash_ledger_entries
                (account_id, source_type, source_id, entry_type, signed_amount)
              SELECT line.account_id, 'DISTRIBUTION_PAYMENT', payment.id,
                     'DISTRIBUTION_CREDIT', payment.paid_amount
              FROM broker.distribution_payments payment
              JOIN broker.distribution_lines line ON line.id=payment.line_id
              WHERE line.round_id=:round AND line.status='PAID'
                AND payment.status='PAID' AND payment.paid_amount>0
              ORDER BY line.account_id
              ON CONFLICT (source_id) WHERE source_type='DISTRIBUTION_PAYMENT' DO NOTHING
              RETURNING account_id, signed_amount
            )
            INSERT INTO broker.cash_balances (account_id, confirmed_amount, version)
            SELECT account_id, SUM(signed_amount), 1 FROM credited GROUP BY account_id ORDER BY account_id
            ON CONFLICT (account_id) DO UPDATE SET
              confirmed_amount=cash_balances.confirmed_amount+EXCLUDED.confirmed_amount,
              version=cash_balances.version+1
            """)
        .param("round", round)
        .update();
  }

  public List<UUID> companyIds(Filter filter) {
    return filtered(
            "SELECT DISTINCT r.company_id " + JOIN + FILTER + " AND r.company_id IS NOT NULL",
            filter,
            null)
        .query(UUID.class)
        .list();
  }

  public Counts counts(Filter filter, List<UUID> companies) {
    return filtered(
            """
            SELECT count(*), count(*) FILTER (WHERE d.status='CALCULATED'),
              count(*) FILTER (WHERE d.status='CONFIRMED'), count(*) FILTER (WHERE d.status='COMPLETED')
            """
                + JOIN
                + FILTER,
            filter,
            companies)
        .query((r, i) -> new Counts(r.getLong(1), r.getLong(2), r.getLong(3), r.getLong(4)))
        .single();
  }

  public long count(Filter filter, List<UUID> companies) {
    return filtered(
            "SELECT count(*) "
                + JOIN
                + FILTER
                + " AND (CAST(:status AS text) IS NULL OR d.status=:status)",
            filter,
            companies)
        .param("status", filter.status() == null ? null : filter.status().name())
        .query(Long.class)
        .single();
  }

  public List<Data> list(Filter filter, List<UUID> companies, int page, int size) {
    return filtered(
            ROWS
                + FILTER
                + """
                AND (CAST(:status AS text) IS NULL OR d.status=:status)
                ORDER BY d.record_at DESC,d.id LIMIT :size OFFSET :offset
                """,
            filter,
            companies)
        .param("status", filter.status() == null ? null : filter.status().name())
        .param("size", size)
        .param("offset", (long) page * size)
        .query(this::data)
        .list();
  }

  private JdbcClient.StatementSpec filtered(String sql, Filter filter, List<UUID> companies) {
    return jdbc.sql(sql)
        .param("product", filter.productName())
        .param("date", filter.confirmedDate())
        .param("allCompanies", companies == null)
        .param(
            "companies",
            companies == null || companies.isEmpty() ? List.of(new UUID(0, 0)) : companies);
  }

  public Optional<Data> detail(UUID id) {
    return jdbc.sql(ROWS + " WHERE d.id=:id").param("id", id).query(this::data).optional();
  }

  public List<Line> lines(UUID id, LineStatus status) {
    return jdbc.sql(
            """
            SELECT l.account_id, l.eligible_quantity::text, l.payable_amount::text,
                   coalesce(p.paid_amount,0)::text, l.status, p.mock_payment_reference
            FROM broker.distribution_lines l
            LEFT JOIN broker.distribution_payments p ON p.line_id=l.id AND p.status='PAID'
            WHERE l.round_id=:id AND (CAST(:status AS text) IS NULL OR l.status=:status)
            ORDER BY l.account_id
            """)
        .param("id", id)
        .param("status", status == null ? null : status.name())
        .query((r, i) ->
            new Line(
                r.getObject(1, UUID.class),
                r.getString(2),
                r.getString(3),
                r.getString(4),
                LineStatus.valueOf(r.getString(5)),
                r.getString(6)))
        .list();
  }

  private Data data(ResultSet r, int index) throws SQLException {
    return new Data(
        r.getObject("id", UUID.class),
        r.getObject("security_id", UUID.class),
        r.getObject("company_id", UUID.class),
        r.getString("title"),
        RoundStatus.valueOf(r.getString("status")),
        r.getLong("version"),
        instant(r, "record_at"),
        instant(r, "confirmed_at"),
        instant(r, "completed_at"),
        r.getBigDecimal("distributable_amount").toBigIntegerExact(),
        r.getObject("request_id", UUID.class),
        instant(r, "requested_at"),
        r.getLong("recipients"),
        r.getLong("holders"),
        r.getBigDecimal("quantity").toBigIntegerExact(),
        r.getBigDecimal("payable").toBigIntegerExact(),
        r.getBigDecimal("paid").toBigIntegerExact());
  }

  private static OffsetDateTime utc(Instant value) {
    return value.atOffset(ZoneOffset.UTC);
  }

  private static Instant instant(ResultSet row, String name) throws SQLException {
    var value = row.getObject(name, OffsetDateTime.class);
    return value == null ? null : value.toInstant();
  }
}
