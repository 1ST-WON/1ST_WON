package com.woncoin.broker.offering.repository;

import com.woncoin.broker.offering.dto.SettlementDtos.*;
import java.math.BigDecimal;
import java.math.BigInteger;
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
public class OfferingSettlementRepository {
  private final JdbcClient jdbc;

  public record Terms(
      long version, String status, Instant closes, BigInteger target, BigInteger price) {}

  public record Order(
      UUID id, UUID account, BigInteger quantity, BigInteger margin, String status) {}

  public record AllocationLine(UUID id, Order order, BigInteger allocated) {}

  public record RegistrationInput(UUID run, BigInteger paid) {}

  public record DecisionInput(String state, BigInteger paid, UUID offering) {}

  public record Snapshot(UUID id, BigInteger supply) {}

  public record Holding(UUID account, BigInteger units) {}

  public Optional<Terms> lockOffering(UUID id) {
    return jdbc.sql(
            "SELECT version,status,closes_at,target_quantity,unit_price FROM broker.offerings WHERE id=? FOR UPDATE")
        .param(id)
        .query((r, i) ->
            new Terms(
                r.getLong(1),
                r.getString(2),
                r.getObject(3, OffsetDateTime.class) == null
                    ? null
                    : r.getObject(3, OffsetDateTime.class).toInstant(),
                r.getBigDecimal(4).toBigIntegerExact(),
                r.getBigDecimal(5).toBigIntegerExact()))
        .optional();
  }

  public List<Order> orders(UUID id) {
    return jdbc.sql(
            """
            SELECT id,account_id,quantity,required_margin,status FROM broker.subscriptions
            WHERE offering_id=? AND status IN ('VALID','RECEIVED') ORDER BY received_at,id FOR UPDATE
            """)
        .param(id)
        .query((r, i) ->
            new Order(
                r.getObject(1, UUID.class),
                r.getObject(2, UUID.class),
                r.getBigDecimal(3).toBigIntegerExact(),
                r.getBigDecimal(4).toBigIntegerExact(),
                r.getString(5)))
        .list();
  }

  public Optional<Allocation> allocation(UUID offering) {
    return jdbc.sql(
            """
            SELECT id,valid_total::text,allocated_total::text,status FROM broker.allocation_runs
            WHERE offering_id=? ORDER BY version DESC,id LIMIT 1
            """)
        .param(offering)
        .query((r, i) ->
            new Allocation(
                r.getObject(1, UUID.class), r.getString(2), r.getString(3), r.getString(4)))
        .optional();
  }

  public UUID createAllocation(
      UUID offering, long version, BigInteger valid, BigInteger allocated, String state) {
    return jdbc.sql(
            """
            INSERT INTO broker.allocation_runs(offering_id,version,valid_total,allocated_total,status)
            VALUES (?,?,?,?,?) RETURNING id
            """)
        .params(offering, version, valid, allocated, state)
        .query(UUID.class)
        .single();
  }

  public void addLine(UUID run, UUID subscription, BigInteger quantity) {
    jdbc.sql(
            "INSERT INTO broker.allocation_lines(allocation_run_id,subscription_id,allocated_quantity) VALUES (?,?,?)")
        .params(run, subscription, quantity)
        .update();
  }

  public List<AllocationLine> lines(UUID run) {
    return jdbc.sql(
            """
            SELECT l.id,s.id,s.account_id,s.quantity,s.required_margin,s.status,l.allocated_quantity
            FROM broker.allocation_lines l JOIN broker.subscriptions s ON s.id=l.subscription_id
            WHERE l.allocation_run_id=? ORDER BY s.account_id,s.id FOR UPDATE OF s
            """)
        .param(run)
        .query((r, i) ->
            new AllocationLine(
                r.getObject(1, UUID.class),
                new Order(
                    r.getObject(2, UUID.class),
                    r.getObject(3, UUID.class),
                    r.getBigDecimal(4).toBigIntegerExact(),
                    r.getBigDecimal(5).toBigIntegerExact(),
                    r.getString(6)),
                r.getBigDecimal(7).toBigIntegerExact()))
        .list();
  }

  public void offeringState(UUID offering, String status) {
    jdbc.sql("UPDATE broker.offerings SET status=?,version=version+1 WHERE id=?")
        .params(status, offering)
        .update();
  }

  public void subscriptionState(UUID id, String status) {
    jdbc.sql("UPDATE broker.subscriptions SET status=? WHERE id=?").params(status, id).update();
  }

  public boolean consume(UUID account, BigInteger released, BigInteger paid) {
    return jdbc.sql(
                """
                UPDATE broker.cash_balances SET confirmed_amount=confirmed_amount-?,
                  reserved_amount=reserved_amount-?,version=version+1
                WHERE account_id=? AND reserved_amount>=? AND confirmed_amount>=?
                """)
            .params(paid, released, account, released, paid)
            .update()
        == 1;
  }

  public void pay(
      UUID run,
      AllocationLine line,
      BigInteger quantity,
      BigInteger paid,
      BigInteger refund,
      String state) {
    UUID id =
        jdbc.sql(
                """
                INSERT INTO broker.subscription_payments(allocation_run_id,allocation_line_id,valid_paid_quantity,paid_amount,refunded_amount,status)
                VALUES (?,?,?,?,?,?) RETURNING id
                """)
            .params(run, line.id(), quantity, paid, refund, state)
            .query(UUID.class)
            .single();
    if (paid.signum() > 0)
      jdbc.sql(
              """
              INSERT INTO broker.cash_ledger_entries(account_id,source_type,source_id,entry_type,signed_amount)
              VALUES (?,'SUBSCRIPTION_PAYMENT',?,'SUBSCRIPTION_DEBIT',?)
              """)
          .params(line.order().account(), id, paid.negate())
          .update();
  }

  public Payment logPayment(UUID run, BigInteger paid, BigInteger refund, String status) {
    UUID id =
        jdbc.sql(
                """
                INSERT INTO broker.payment_reconciliation_runs(allocation_run_id,valid_paid_quantity,refunded_amount,status,completed_at)
                VALUES (?,?,?,?,now()) RETURNING id
                """)
            .params(run, paid, refund, status)
            .query(UUID.class)
            .single();
    return new Payment(id, paid.toString(), refund.toString(), status);
  }

  public Optional<Payment> payment(UUID offering) {
    return jdbc.sql(
            """
            SELECT p.id,p.valid_paid_quantity::text,p.refunded_amount::text,p.status
            FROM broker.payment_reconciliation_runs p JOIN broker.allocation_runs a ON a.id=p.allocation_run_id
            WHERE a.offering_id=? ORDER BY a.version DESC,a.id LIMIT 1
            """)
        .param(offering)
        .query((r, i) ->
            new Payment(r.getObject(1, UUID.class), r.getString(2), r.getString(3), r.getString(4)))
        .optional();
  }

  public Optional<RegistrationInput> registrationInput(UUID offering, UUID payment) {
    return jdbc.sql(
            """
            SELECT a.id,p.valid_paid_quantity FROM broker.payment_reconciliation_runs p
            JOIN broker.allocation_runs a ON a.id=p.allocation_run_id
            WHERE p.id=? AND a.offering_id=? AND p.status='CONFIRMED' AND a.status='CONFIRMED'
            """)
        .params(payment, offering)
        .query((r, i) ->
            new RegistrationInput(
                r.getObject(1, UUID.class), r.getBigDecimal(2).toBigIntegerExact()))
        .optional();
  }

  public Optional<Registration> registered(UUID payment) {
    return jdbc.sql(
            "SELECT id,status,approved_quantity::text FROM broker.electronic_registrations WHERE payment_reconciliation_id=?")
        .param(payment)
        .query(
            (r, i) -> new Registration(r.getObject(1, UUID.class), r.getString(2), r.getString(3)))
        .optional();
  }

  public UUID register(UUID run, UUID payment) {
    return jdbc.sql(
            "INSERT INTO broker.electronic_registrations(allocation_run_id,payment_reconciliation_id) VALUES (?,?) RETURNING id")
        .params(run, payment)
        .query(UUID.class)
        .single();
  }

  public Optional<Registration> registration(UUID id) {
    return jdbc.sql(
            "SELECT id,status,approved_quantity::text FROM broker.electronic_registrations WHERE id=?")
        .param(id)
        .query(
            (r, i) -> new Registration(r.getObject(1, UUID.class), r.getString(2), r.getString(3)))
        .optional();
  }

  public Optional<DecisionInput> lockRegistration(UUID id) {
    return jdbc.sql(
            """
            SELECT e.status,p.valid_paid_quantity,a.offering_id
            FROM broker.electronic_registrations e JOIN broker.payment_reconciliation_runs p ON p.id=e.payment_reconciliation_id
            JOIN broker.allocation_runs a ON a.id=e.allocation_run_id WHERE e.id=? FOR UPDATE OF e
            """)
        .param(id)
        .query((r, i) ->
            new DecisionInput(
                r.getString(1), r.getBigDecimal(2).toBigIntegerExact(), r.getObject(3, UUID.class)))
        .optional();
  }

  public Registration decide(UUID id, Decide decide, BigInteger approved) {
    jdbc.sql(
            "UPDATE broker.electronic_registrations SET status=?,external_reference=?,approved_quantity=? WHERE id=?")
        .params(decide.decision().name(), decide.externalReference(), approved, id)
        .update();
    return new Registration(
        id, decide.decision().name(), approved == null ? null : approved.toString());
  }

  public boolean lockSecurity(UUID id) {
    return jdbc.sql("SELECT 1 FROM broker.securities WHERE id=? FOR UPDATE")
        .param(id)
        .query(Integer.class)
        .optional()
        .isPresent();
  }

  public Optional<BigInteger> gross(UUID security, UUID issuance) {
    return jdbc.sql(
            """
            SELECT i.approved_total*o.unit_price FROM broker.initial_issuances i JOIN broker.securities s ON s.id=i.security_id
            JOIN broker.offerings o ON o.id=s.offering_id
            WHERE i.id=? AND i.security_id=? AND i.status='COMPLETED' AND i.ledger_status='APPLIED' AND i.reconciled_at IS NOT NULL
            """)
        .params(issuance, security)
        .query(BigDecimal.class)
        .optional()
        .map(BigDecimal::toBigIntegerExact);
  }

  public Optional<Payout> payout(UUID issuance) {
    return jdbc.sql(
            "SELECT id,(gross_amount-fee_amount)::text,status FROM broker.funding_payouts WHERE issuance_id=?")
        .param(issuance)
        .query((r, i) -> new Payout(r.getObject(1, UUID.class), r.getString(2), r.getString(3)))
        .optional();
  }

  public Payout payout(UUID issuance, BigInteger gross, BigInteger fee) {
    BigInteger payable = gross.subtract(fee);
    UUID id =
        jdbc.sql(
                "INSERT INTO broker.funding_payouts(issuance_id,gross_amount,fee_amount,paid_amount,status) VALUES (?,?,?,?,'PAID') RETURNING id")
            .params(issuance, gross, fee, payable)
            .query(UUID.class)
            .single();
    return new Payout(id, payable.toString(), "PAID");
  }

  public Optional<Payout> fundingResult(UUID security, UUID payout) {
    return jdbc.sql(
            """
            SELECT f.id,(f.gross_amount-f.fee_amount)::text,f.status
            FROM broker.funding_payouts f JOIN broker.initial_issuances i ON i.id=f.issuance_id
            WHERE i.security_id=? AND f.id=?
            """)
        .params(security, payout)
        .query((r, i) -> new Payout(r.getObject(1, UUID.class), r.getString(2), r.getString(3)))
        .optional();
  }

  public boolean approvedReport(UUID security, UUID report) {
    return jdbc.sql(
            """
            SELECT EXISTS(SELECT 1 FROM broker.securities s JOIN broker.offerings o ON o.id=s.offering_id
            JOIN broker.issuance_applications a ON a.id=o.application_id JOIN broker.project_reviews p ON p.id=a.review_id
            JOIN broker.performance_reports r ON r.external_project_id=p.external_project_id
            WHERE s.id=? AND s.lifecycle_status='ISSUED' AND r.id=? AND r.review_status='APPROVED'
              AND (r.security_id IS NULL OR r.security_id=s.id))
            """)
        .params(security, report)
        .query(Boolean.class)
        .single();
  }

  public Optional<Snapshot> snapshot(UUID security, Instant recordAt) {
    return jdbc.sql(
            """
            SELECT s.id,s.total_supply FROM broker.ledger_snapshots s
            WHERE s.security_id=? AND s.created_at<=? AND NOT EXISTS (
              SELECT 1 FROM broker.snapshot_balances b WHERE b.snapshot_id=s.id
                AND (b.pending_db_delta<>0 OR b.chain_quantity<>b.ledger_quantity))
              AND NOT EXISTS (SELECT 1 FROM broker.reconciliation_cases c WHERE c.snapshot_id=s.id AND c.status<>'RESOLVED')
              AND s.total_supply=(SELECT coalesce(sum(b.ledger_quantity),0) FROM broker.snapshot_balances b WHERE b.snapshot_id=s.id)
            ORDER BY s.ledger_version DESC,s.block_number DESC,s.created_at DESC,s.id LIMIT 1
            """)
        .params(security, OffsetDateTime.ofInstant(recordAt, ZoneOffset.UTC))
        .query((r, i) ->
            new Snapshot(r.getObject(1, UUID.class), r.getBigDecimal(2).toBigIntegerExact()))
        .optional();
  }

  public List<Holding> holdings(UUID snapshot) {
    return jdbc.sql(
            "SELECT account_id,ledger_quantity FROM broker.snapshot_balances WHERE snapshot_id=? AND ledger_quantity>0 ORDER BY account_id")
        .param(snapshot)
        .query((r, i) ->
            new Holding(r.getObject(1, UUID.class), r.getBigDecimal(2).toBigIntegerExact()))
        .list();
  }

  public boolean distributionExists(UUID security, UUID report) {
    return jdbc.sql(
            "SELECT EXISTS (SELECT 1 FROM broker.distribution_rounds WHERE security_id=? AND report_id=?)")
        .params(security, report)
        .query(Boolean.class)
        .single();
  }

  public Distribution distribute(
      UUID security, Distribute request, UUID snapshot, BigInteger pot, int share, String status) {
    UUID id =
        jdbc.sql(
                """
                INSERT INTO broker.distribution_rounds(security_id,report_id,snapshot_id,record_at,timezone,distributable_amount,investor_share_bps,status)
                VALUES (?,?,?,?,?,?,?,?) RETURNING id
                """)
            .params(
                security,
                request.reportId(),
                snapshot,
                OffsetDateTime.ofInstant(request.recordAt(), ZoneOffset.UTC),
                request.timezone(),
                pot,
                share,
                status)
            .query(UUID.class)
            .single();
    return new Distribution(id, snapshot, status, null);
  }

  public void distributionLine(UUID id, Holding holding, BigInteger amount) {
    jdbc.sql(
            "INSERT INTO broker.distribution_lines(round_id,account_id,eligible_quantity,payable_amount,status) VALUES (?,?,?,?,?)")
        .params(
            id,
            holding.account(),
            holding.units(),
            amount,
            amount.signum() == 0 ? "ZERO_AMOUNT" : "PENDING")
        .update();
  }
}
