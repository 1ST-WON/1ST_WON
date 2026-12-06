package com.woncoin.broker.offering.repository;

import com.woncoin.broker.offering.dto.SettlementDtos.Allocation;
import com.woncoin.broker.offering.dto.SettlementDtos.Payment;
import com.woncoin.broker.offering.dto.SettlementDtos.Registration;
import com.woncoin.broker.offering.dto.SettlementProgress.Issuance;
import com.woncoin.broker.offering.dto.SettlementProgress.Payout;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class SettlementProgressRepository {
  private final JdbcClient jdbc;

  public record Row(
      UUID offeringId,
      UUID securityId,
      String lifecycleStatus,
      String subscriptionCount,
      String requestedQuantity,
      Allocation allocation,
      Payment payment,
      Registration registration,
      String registrationReference,
      Issuance issuance,
      Payout payout) {}

  public Map<UUID, Row> byOffering(List<UUID> ids) {
    if (ids.isEmpty()) return Map.of();
    return jdbc
        .sql(
            """
            SELECT o.id AS offering_id, s.id AS security_id, s.lifecycle_status,
                   sub.subscription_count, sub.requested_quantity,
                   a.id AS allocation_id, a.valid_total::text, a.allocated_total::text,
                   a.status AS allocation_status,
                   p.id AS payment_id, p.valid_paid_quantity::text, p.refunded_amount::text,
                   p.status AS payment_status,
                   e.id AS registration_id, e.status AS registration_status,
                   e.approved_quantity::text, e.external_reference,
                   i.id AS issuance_id, i.status AS issuance_status, i.ledger_status,
                   i.issued_at, i.reconciled_at,
                   f.id AS payout_id, f.gross_amount::text, f.fee_amount::text,
                   f.paid_amount::text, f.status AS payout_status
            FROM broker.offerings o
            LEFT JOIN LATERAL (
              SELECT count(*)::text AS subscription_count,
                     COALESCE(sum(quantity), 0)::text AS requested_quantity
              FROM broker.subscriptions WHERE offering_id=o.id
            ) sub ON true
            LEFT JOIN LATERAL (
              SELECT id, valid_total, allocated_total, status FROM broker.allocation_runs
              WHERE offering_id=o.id ORDER BY version DESC,id LIMIT 1
            ) a ON true
            LEFT JOIN broker.payment_reconciliation_runs p ON p.allocation_run_id=a.id
            LEFT JOIN LATERAL (
              SELECT id, status, approved_quantity, external_reference FROM broker.electronic_registrations
              WHERE payment_reconciliation_id=p.id ORDER BY id LIMIT 1
            ) e ON true
            LEFT JOIN broker.securities s ON s.offering_id=o.id
            LEFT JOIN broker.initial_issuances i ON i.security_id=s.id
            LEFT JOIN broker.funding_payouts f ON f.issuance_id=i.id
            WHERE o.id IN (:ids)
            """)
        .param("ids", ids)
        .query(this::mapRow)
        .list()
        .stream()
        .collect(Collectors.toMap(Row::offeringId, Function.identity()));
  }

  private Row mapRow(ResultSet row, int index) throws SQLException {
    UUID allocation = row.getObject("allocation_id", UUID.class);
    UUID payment = row.getObject("payment_id", UUID.class);
    UUID registration = row.getObject("registration_id", UUID.class);
    UUID issuance = row.getObject("issuance_id", UUID.class);
    UUID payout = row.getObject("payout_id", UUID.class);
    return new Row(
        row.getObject("offering_id", UUID.class),
        row.getObject("security_id", UUID.class),
        row.getString("lifecycle_status"),
        row.getString("subscription_count"),
        row.getString("requested_quantity"),
        allocation == null
            ? null
            : new Allocation(
                allocation,
                row.getString("valid_total"),
                row.getString("allocated_total"),
                row.getString("allocation_status")),
        payment == null
            ? null
            : new Payment(
                payment,
                row.getString("valid_paid_quantity"),
                row.getString("refunded_amount"),
                row.getString("payment_status")),
        registration == null
            ? null
            : new Registration(
                registration,
                row.getString("registration_status"),
                row.getString("approved_quantity")),
        row.getString("external_reference"),
        issuance == null
            ? null
            : new Issuance(
                issuance,
                row.getString("issuance_status"),
                row.getString("ledger_status"),
                instant(row, "issued_at"),
                instant(row, "reconciled_at")),
        payout == null
            ? null
            : new Payout(
                payout,
                row.getString("gross_amount"),
                row.getString("fee_amount"),
                row.getString("paid_amount"),
                row.getString("payout_status")));
  }

  private static Instant instant(ResultSet row, String column) throws SQLException {
    var value = row.getObject(column, OffsetDateTime.class);
    return value == null ? null : value.toInstant();
  }
}
