package com.woncoin.broker.issuerreport.repository;

import com.woncoin.broker.issuerreport.dto.IssuerReports.*;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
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
public class IssuerReportRepository {
  private static final String OFFERING =
      """
      FROM broker.offerings o JOIN broker.issuance_applications a ON a.id=o.application_id
      JOIN broker.project_reviews p ON p.id=a.review_id
      """;
  private static final String SECURITY =
      OFFERING + " JOIN broker.securities s ON s.offering_id=o.id ";
  private static final String EVENTS =
      """
      WITH grouped AS (
        SELECT o.id,CASE e.entry_type WHEN 'BUY' THEN 'TRANSFER' ELSE e.entry_type END AS type,
          abs(sum(e.signed_quantity)) AS units,max(e.posted_at) AS recorded
        FROM broker.rights_ledger_entries e JOIN broker.chain_operations o ON o.id=e.operation_id
        WHERE e.security_id=:id AND o.status='COMPLETED' AND e.entry_type IN ('ISSUE','BUY','BURN')
        GROUP BY o.id,e.entry_type
      )
      FROM grouped WHERE (CAST(:kind AS text) IS NULL OR type=:kind)
        AND (CAST(:start AS timestamptz) IS NULL OR recorded>=:start)
        AND (CAST(:end AS timestamptz) IS NULL OR recorded<:end)
      """;
  private final JdbcClient jdbc;

  public Optional<UUID> offeringProject(UUID id) {
    return jdbc.sql("SELECT p.external_project_id " + OFFERING + " WHERE o.id=?")
        .param(id)
        .query(UUID.class)
        .optional();
  }

  public Optional<UUID> securityProject(UUID id) {
    return jdbc.sql("SELECT p.external_project_id " + SECURITY + " WHERE s.id=?")
        .param(id)
        .query(UUID.class)
        .optional();
  }

  public Optional<UUID> contractProject(UUID id) {
    return jdbc.sql(
            """
            SELECT p.external_project_id FROM broker.investment_contracts c
            JOIN broker.issuance_applications a ON a.id=c.application_id
            JOIN broker.project_reviews p ON p.id=a.review_id WHERE c.id=?
            """)
        .param(id)
        .query(UUID.class)
        .optional();
  }

  public Optional<UUID> roundProject(UUID id) {
    return jdbc.sql(
            "SELECT p.external_project_id "
                + SECURITY
                + " JOIN broker.distribution_rounds r ON r.security_id=s.id WHERE r.id=?")
        .param(id)
        .query(UUID.class)
        .optional();
  }

  public Round round(UUID id) {
    return jdbc.sql("SELECT status,version FROM broker.distribution_rounds WHERE id=?")
        .param(id)
        .query((r, i) -> new Round(id, r.getString(1), r.getLong(2)))
        .single();
  }

  // 사업의 현재 계약은 가장 최근 발행 신청의 가장 높은 버전이다.
  private static final String CURRENT_CONTRACT =
      """
      FROM broker.investment_contracts c
      WHERE c.application_id=(
        SELECT a.id FROM broker.issuance_applications a
        JOIN broker.project_reviews p ON p.id=a.review_id
        WHERE p.external_project_id=? ORDER BY a.created_at DESC,a.id LIMIT 1)
      ORDER BY c.version DESC,c.id LIMIT 1
      """;

  public Optional<Contract> currentContract(UUID project) {
    return jdbc.sql("SELECT c.id,c.version,c.terms,c.status,c.accepted_at " + CURRENT_CONTRACT)
        .param(project)
        .query((r, i) ->
            new Contract(
                r.getObject(1, UUID.class),
                r.getInt(2),
                r.getString(3),
                r.getString(4),
                instant(r, 5)))
        .optional();
  }

  public Optional<String> currentContractPdf(UUID projectId, UUID contractId, int version) {
    return jdbc.sql(
            "SELECT d.object_ref FROM (SELECT c.id,c.version,c.status,c.contract_document_id "
                + CURRENT_CONTRACT
                + """
                ) selected
                JOIN broker.investment_contract_documents d ON d.id=selected.contract_document_id
                WHERE selected.id=? AND selected.version=? AND selected.status IN ('PROPOSED','ACCEPTED')
                """)
        .params(projectId, contractId, version)
        .query(String.class)
        .optional();
  }

  public Optional<Instant> opensAt(UUID id) {
    return jdbc.sql("SELECT opens_at FROM broker.offerings WHERE id=?")
        .param(id)
        .query((r, i) -> Optional.ofNullable(instant(r, 1)))
        .single();
  }

  // 한국 날짜·투자자별로 묶은 청약이다. 청약 한도 집계처럼 계좌가 아니라 투자자로 묶어야 여러 계좌를 가진 한 사람이
  // 여러 명으로 세어지지 않는다. 투자자 ID는 서비스 밖으로 내보내지 않는다.
  public List<InvestorDay> investorDays(UUID id, Instant before) {
    return jdbc.sql(
            """
            SELECT (s.received_at AT TIME ZONE 'Asia/Seoul')::date AS day,a.investor_id,
              sum(s.quantity)::text,sum(s.quantity*o.unit_price)::text
            FROM broker.subscriptions s JOIN broker.offerings o ON o.id=s.offering_id
              JOIN broker.securities_accounts a ON a.id=s.account_id
            WHERE s.offering_id=:id AND s.status NOT IN ('INVALID','CANCELLED') AND s.received_at<:before
            GROUP BY day,a.investor_id ORDER BY day
            """)
        .param("id", id)
        .param("before", time(before))
        .query((r, i) ->
            new InvestorDay(
                r.getObject(1, LocalDate.class),
                r.getObject(2, UUID.class),
                new BigInteger(r.getString(3)),
                new BigDecimal(r.getString(4))))
        .list();
  }

  public PerformanceReports performanceReports(UUID project, int page, int size) {
    var items =
        jdbc.sql(
                """
                SELECT id,review_status,reason FROM broker.performance_reports
                WHERE external_project_id=:project
                ORDER BY submitted_at DESC,id LIMIT :size OFFSET :offset
                """)
            .param("project", project)
            .param("size", size)
            .param("offset", (long) page * size)
            .query((r, i) ->
                new PerformanceReport(r.getObject(1, UUID.class), r.getString(2), r.getString(3)))
            .list();
    long total =
        jdbc.sql("SELECT count(*) FROM broker.performance_reports WHERE external_project_id=?")
            .param(project)
            .query(Long.class)
            .single();
    return new PerformanceReports(items, page, size, total);
  }

  public Reviews reviews(UUID project, int page, int size) {
    var items =
        jdbc.sql(
                """
                SELECT p.id,p.status,d.reason,d.occurred_at FROM broker.project_reviews p
                LEFT JOIN LATERAL (SELECT a.reason,a.occurred_at FROM broker.review_actions a
                  WHERE a.review_id=p.id AND a.action_type IN ('APPROVE','REJECT','REQUEST_SUPPLEMENT')
                  ORDER BY a.occurred_at DESC,a.id DESC LIMIT 1) d ON true
                WHERE p.external_project_id=:project
                ORDER BY d.occurred_at DESC NULLS FIRST,p.id LIMIT :size OFFSET :offset
                """)
            .param("project", project)
            .param("size", size)
            .param("offset", (long) page * size)
            .query((r, i) ->
                new Review(
                    r.getObject(1, UUID.class), r.getString(2), r.getString(3), instant(r, 4)))
            .list();
    long total =
        jdbc.sql("SELECT count(*) FROM broker.project_reviews WHERE external_project_id=?")
            .param(project)
            .query(Long.class)
            .single();
    return new Reviews(items, page, size, total);
  }

  public Valuations valuations(UUID project, int page, int size) {
    String from =
        """
         FROM broker.valuations v JOIN broker.project_reviews p ON p.id=v.review_id
        WHERE p.external_project_id=:project
        """;
    var items =
        jdbc.sql(
                "SELECT v.id,v.estimated_value::text,v.outcome,v.summary"
                    + from
                    + " ORDER BY v.evaluated_at DESC,v.id LIMIT :size OFFSET :offset")
            .param("project", project)
            .param("size", size)
            .param("offset", (long) page * size)
            .query((r, i) ->
                new Valuation(
                    r.getObject(1, UUID.class), r.getString(2), r.getString(3), r.getString(4)))
            .list();
    long total =
        jdbc.sql("SELECT count(*)" + from).param("project", project).query(Long.class).single();
    return new Valuations(items, page, size, total);
  }

  public Offering offering(UUID id) {
    return jdbc.sql(
            """
            SELECT o.status,o.unit_price::text,o.target_quantity::text,o.opens_at,o.closes_at,
              coalesce(sum(s.quantity),0)::text,count(DISTINCT s.account_id)
            FROM broker.offerings o LEFT JOIN broker.subscriptions s ON s.offering_id=o.id
              AND s.status NOT IN ('INVALID','CANCELLED')
            WHERE o.id=? GROUP BY o.id
            """)
        .param(id)
        .query((r, i) ->
            new Offering(
                id,
                r.getString(1),
                r.getString(2),
                r.getString(3),
                instant(r, 4),
                instant(r, 5),
                r.getString(6),
                r.getLong(7)))
        .single();
  }

  public Distributions distributions(UUID id, int page, int size) {
    var items =
        jdbc.sql(
                """
                SELECT r.id,r.status,r.record_at,
                  coalesce((SELECT sum(l.payable_amount) FROM broker.distribution_lines l
                    WHERE l.round_id=r.id),0)::text,
                  coalesce((SELECT sum(m.paid_amount) FROM broker.distribution_lines l
                    JOIN broker.distribution_payments m ON m.line_id=l.id
                    WHERE l.round_id=r.id AND m.status='PAID'),0)::text,
                  r.version,q.id
                FROM broker.distribution_rounds r LEFT JOIN broker.payout_requests q ON q.round_id=r.id
                WHERE r.security_id=:id ORDER BY r.record_at DESC,r.id LIMIT :size OFFSET :offset
                """)
            .param("id", id)
            .param("size", size)
            .param("offset", (long) page * size)
            .query((r, i) ->
                new Distribution(
                    r.getObject(1, UUID.class),
                    r.getString(2),
                    instant(r, 3),
                    r.getString(4),
                    r.getString(5),
                    r.getLong(6),
                    r.getObject(7, UUID.class)))
            .list();
    long total =
        jdbc.sql("SELECT count(*) FROM broker.distribution_rounds WHERE security_id=?")
            .param(id)
            .query(Long.class)
            .single();
    return new Distributions(items, page, size, total);
  }

  public Allocation allocation(UUID id) {
    return jdbc.sql(
            """
            SELECT o.status,coalesce(r.allocated_total,0)::text,coalesce(q.valid_paid_quantity,0)::text,
              CASE WHEN r.status='FAILED' THEN 'SUBSCRIPTION_SHORTFALL'
                   WHEN q.status='FAILED' THEN 'PAYMENT_SHORTFALL' END
            FROM broker.offerings o
            LEFT JOIN LATERAL (SELECT * FROM broker.allocation_runs WHERE offering_id=o.id
              ORDER BY version DESC,id DESC LIMIT 1) r ON true
            LEFT JOIN broker.payment_reconciliation_runs q ON q.allocation_run_id=r.id
            WHERE o.id=?
            """)
        .param(id)
        .query((r, i) ->
            new Allocation(r.getString(1), r.getString(2), r.getString(3), r.getString(4)))
        .single();
  }

  public Issuance issuance(UUID id) {
    return jdbc.sql(
            """
            SELECT CASE WHEN i.status='COMPLETED' THEN 'COMPLETED'
                        WHEN o.status='RECONCILING' AND f.confirmed THEN 'RECONCILING'
                        WHEN o.status='ON_HOLD' OR i.status='ON_HOLD' THEN 'ON_HOLD'
                        WHEN o.status='FAILED' THEN 'FAILED' ELSE coalesce(i.status,'PENDING') END,
              CASE WHEN f.confirmed OR i.status='COMPLETED' THEN i.approved_total ELSE 0 END::text,
              i.reconciled_at
            FROM broker.securities s LEFT JOIN broker.initial_issuances i ON i.security_id=s.id
            LEFT JOIN broker.chain_operations o ON o.operation_type='ISSUANCE' AND o.business_id=i.id
            CROSS JOIN LATERAL (SELECT EXISTS (
              SELECT 1 FROM broker.chain_attempts a JOIN broker.chain_operation_steps t ON t.id=a.step_id
              WHERE a.operation_id=o.id AND t.step_type='ISSUE' AND a.submission_status='FINALIZED'
                AND a.receipt_status=1) AS confirmed) f WHERE s.id=?
            """)
        .param(id)
        .query((r, i) -> new Issuance(r.getString(1), r.getString(2), instant(r, 3)))
        .single();
  }

  public Funding funding(UUID id) {
    return jdbc.sql(
            """
            SELECT coalesce(f.gross_amount,0)::text,coalesce(f.fee_amount,0)::text,
              coalesce(f.gross_amount-f.fee_amount,0)::text,coalesce(f.paid_amount,0)::text,coalesce(f.status,'PENDING')
            FROM broker.securities s LEFT JOIN broker.initial_issuances i ON i.security_id=s.id
            LEFT JOIN broker.funding_payouts f ON f.issuance_id=i.id WHERE s.id=?
            """)
        .param(id)
        .query((r, i) ->
            new Funding(
                r.getString(1), r.getString(2), r.getString(3), r.getString(4), r.getString(5)))
        .single();
  }

  public Rights rights(UUID id, Instant asOf) {
    return jdbc.sql(
            """
            SELECT s.lifecycle_status::text,coalesce(snap.total_supply,0)::text,
              (SELECT count(distinct a.investor_id) FROM broker.snapshot_balances b
                JOIN broker.securities_accounts a ON a.id=b.account_id
                WHERE b.snapshot_id=snap.id AND b.ledger_quantity>0),snap.created_at
            FROM broker.securities s
            LEFT JOIN LATERAL (SELECT d.id,d.total_supply,d.created_at FROM broker.ledger_snapshots d
              WHERE d.security_id=s.id AND d.created_at<=:asOf
                AND NOT EXISTS (SELECT 1 FROM broker.snapshot_balances b WHERE b.snapshot_id=d.id
                  AND (b.chain_quantity<>b.ledger_quantity OR b.pending_db_delta<>0))
                AND NOT EXISTS (SELECT 1 FROM broker.reconciliation_cases c WHERE c.snapshot_id=d.id AND c.status<>'RESOLVED')
                AND d.total_supply=(SELECT coalesce(sum(b.ledger_quantity),0) FROM broker.snapshot_balances b WHERE b.snapshot_id=d.id)
              ORDER BY d.ledger_version DESC,d.block_number DESC,d.created_at DESC,d.id DESC LIMIT 1) snap ON true
            WHERE s.id=:id
            """)
        .param("id", id)
        .param("asOf", time(asOf))
        .query(
            (r, i) -> new Rights(id, r.getString(1), r.getString(2), r.getLong(3), instant(r, 4)))
        .single();
  }

  public Events events(UUID id, Instant from, Instant to, EventType type, int page, int size) {
    String[] query = EVENTS.split("FROM grouped", 2);
    String filter = " FROM grouped" + query[1];
    var items =
        filter(
                query[0]
                    + " SELECT type,units::text,recorded"
                    + filter
                    + " ORDER BY recorded DESC,id,type LIMIT :size OFFSET :offset",
                id,
                from,
                to,
                type)
            .param("size", size)
            .param("offset", (long) page * size)
            .query((r, i) ->
                new Event(EventType.valueOf(r.getString(1)), r.getString(2), instant(r, 3)))
            .list();
    long total =
        filter(query[0] + " SELECT count(*)" + filter, id, from, to, type)
            .query(Long.class)
            .single();
    return new Events(items, page, size, total);
  }

  private JdbcClient.StatementSpec filter(
      String sql, UUID id, Instant from, Instant to, EventType type) {
    return jdbc.sql(sql)
        .param("id", id)
        .param("start", time(from))
        .param("end", time(to))
        .param("kind", type == null ? null : type.name());
  }

  public Trading trading(UUID id, Instant from, Instant to) {
    return jdbc.sql(
            """
            SELECT count(*),coalesce(sum(e.quantity),0)::text,
              coalesce(sum(e.quantity) FILTER (WHERE EXISTS (
                SELECT 1 FROM broker.chain_operations o JOIN broker.chain_operation_steps t ON t.operation_id=o.id
                JOIN broker.chain_attempts a ON a.step_id=t.id
                WHERE o.security_id=e.security_id AND o.business_id=e.id AND o.operation_type='EXECUTION'
                  AND t.step_type='TRANSFER' AND a.receipt_status=1 AND a.submission_status='FINALIZED'
              )),0)::text
            FROM broker.executions e WHERE e.security_id=:id
              AND (CAST(:start AS timestamptz) IS NULL OR e.executed_at>=:start)
              AND (CAST(:end AS timestamptz) IS NULL OR e.executed_at<:end)
            """)
        .param("id", id)
        .param("start", time(from))
        .param("end", time(to))
        .query((r, i) -> new Trading(r.getLong(1), r.getString(2), r.getString(3)))
        .single();
  }

  public Closeout closeout(UUID id) {
    return jdbc.sql(
            """
            SELECT coalesce(c.status,'PENDING'),
              coalesce((SELECT sum(p.confirmed_quantity) FROM broker.positions p WHERE p.security_id=s.id),0)::text,
              coalesce((SELECT -sum(e.signed_quantity) FROM broker.rights_ledger_entries e
                JOIN broker.chain_operations o ON o.id=e.operation_id AND o.status='COMPLETED'
                WHERE e.security_id=s.id AND e.entry_type='BURN'),0)::text,c.completed_at
            FROM broker.securities s LEFT JOIN broker.closeouts c ON c.security_id=s.id WHERE s.id=?
            """)
        .param(id)
        .query(
            (r, i) -> new Closeout(r.getString(1), r.getString(2), r.getString(3), instant(r, 4)))
        .single();
  }

  private static OffsetDateTime time(Instant value) {
    return value == null ? null : OffsetDateTime.ofInstant(value, ZoneOffset.UTC);
  }

  private static Instant instant(ResultSet result, int column) throws SQLException {
    OffsetDateTime value = result.getObject(column, OffsetDateTime.class);
    return value == null ? null : value.toInstant();
  }
}
