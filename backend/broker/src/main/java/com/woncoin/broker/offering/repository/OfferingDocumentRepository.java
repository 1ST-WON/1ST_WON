package com.woncoin.broker.offering.repository;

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
public class OfferingDocumentRepository {
  private static final String FROM =
      """
      FROM broker.offerings o
      JOIN broker.issuance_applications a ON a.id=o.application_id
      JOIN broker.project_reviews r ON r.id=a.review_id
      """;
  private static final String SELECT =
      """
      SELECT o.id, o.title, r.company_id, o.status, o.version, o.target_quantity * o.unit_price AS amount,
             o.opens_at, o.closes_at, o.risk_summary, o.published_at,
             o.disclosure_version, o.disclosure_registered_at,
             f.external_reference, f.submitted_at, f.effective_at, f.document_ref
      """
          + FROM
          + """
          LEFT JOIN LATERAL (
            SELECT external_reference, submitted_at, effective_at, document_ref
            FROM broker.offering_filings WHERE offering_id=o.id AND decision='APPROVED'
            ORDER BY effective_at DESC NULLS FIRST, id LIMIT 1
          ) f ON true
          """;

  public record View(
      UUID id,
      String title,
      UUID companyId,
      String status,
      long version,
      String amount,
      Instant opensAt,
      Instant closesAt,
      String riskSummary,
      Instant publishedAt,
      int disclosureVersion,
      Instant disclosureAt,
      String filingReference,
      Instant submittedAt,
      Instant effectiveAt,
      boolean filingFile) {}

  private final JdbcClient jdbc;

  public Optional<View> view(UUID id) {
    return jdbc.sql(SELECT + " WHERE o.id=:id").param("id", id).query(this::mapView).optional();
  }

  public List<View> views(boolean publication, String filter, int page, int size) {
    return jdbc.sql(
            SELECT + filter(publication, filter) + " ORDER BY o.id LIMIT :size OFFSET :offset")
        .param("size", size)
        .param("offset", (long) page * size)
        .query(this::mapView)
        .list();
  }

  public long count(boolean publication, String filter) {
    return jdbc.sql("SELECT count(*) " + FROM + filter(publication, filter))
        .query(Long.class)
        .single();
  }

  private static String filter(boolean publication, String filter) {
    if (filter == null) {
      return "";
    }
    if (publication) {
      return "COMPLETE".equals(filter)
          ? " WHERE o.published_at IS NOT NULL"
          : " WHERE o.published_at IS NULL AND o.status <> 'CANCELLED'";
    }
    return "SUBMITTED".equals(filter)
        ? " WHERE EXISTS (SELECT 1 FROM broker.offering_filings f WHERE f.offering_id=o.id AND f.decision='APPROVED')"
        : " WHERE NOT EXISTS (SELECT 1 FROM broker.offering_filings f WHERE f.offering_id=o.id AND f.decision='APPROVED')";
  }

  private View mapView(ResultSet row, int index) throws SQLException {
    return new View(
        row.getObject("id", UUID.class),
        row.getString("title"),
        row.getObject("company_id", UUID.class),
        row.getString("status"),
        row.getLong("version"),
        row.getBigDecimal("amount").toBigIntegerExact().toString(),
        instant(row, "opens_at"),
        instant(row, "closes_at"),
        row.getString("risk_summary"),
        instant(row, "published_at"),
        row.getInt("disclosure_version"),
        instant(row, "disclosure_registered_at"),
        row.getString("external_reference"),
        instant(row, "submitted_at"),
        instant(row, "effective_at"),
        row.getString("document_ref") != null);
  }

  private static Instant instant(ResultSet row, String column) throws SQLException {
    var timestamp = row.getObject(column, OffsetDateTime.class);
    return timestamp == null ? null : timestamp.toInstant();
  }

  public long submitFiling(UUID id, String key, Instant at) {
    jdbc.sql(
            """
            INSERT INTO broker.offering_filings
              (offering_id, external_reference, decision, effective_at, submitted_at, document_ref)
            VALUES (:id, :reference, 'APPROVED', :at, :at, :key)
            """)
        .param("id", id)
        .param("reference", "MOCK-" + UUID.randomUUID())
        .param("at", OffsetDateTime.ofInstant(at, ZoneOffset.UTC))
        .param("key", key)
        .update();
    return jdbc.sql(
            """
            UPDATE broker.offerings SET status='FILING_APPROVED', disclosure_ref=:key,
                disclosure_registered_at=:at, disclosure_version=disclosure_version+1, version=version+1
            WHERE id=:id RETURNING version
            """)
        .param("id", id)
        .param("key", key)
        .param("at", OffsetDateTime.ofInstant(at, ZoneOffset.UTC))
        .query(Long.class)
        .single();
  }

  public Optional<String> filingDocument(UUID id) {
    return jdbc.sql(
            """
            SELECT document_ref FROM broker.offering_filings
            WHERE offering_id=:id AND document_ref IS NOT NULL
            ORDER BY submitted_at DESC, id LIMIT 1
            """)
        .param("id", id)
        .query(String.class)
        .optional();
  }

  public Optional<String> disclosureDocument(UUID id) {
    return jdbc.sql(
            """
            SELECT disclosure_ref FROM broker.offerings
            WHERE id=:id AND disclosure_registered_at IS NOT NULL
            """)
        .param("id", id)
        .query(String.class)
        .optional();
  }

  public Optional<String> publicDisclosureDocument(UUID id) {
    return jdbc.sql(
            """
            SELECT o.disclosure_ref FROM broker.offerings o
            WHERE o.id=:id AND o.disclosure_registered_at IS NOT NULL
              AND o.published_at IS NOT NULL
              AND EXISTS (
                SELECT 1 FROM broker.offering_filings f
                WHERE f.offering_id=o.id AND f.document_ref=o.disclosure_ref
                  AND f.decision='APPROVED'
              )
            """)
        .param("id", id)
        .query(String.class)
        .optional();
  }

  public boolean references(String key) {
    return jdbc.sql(
            """
            SELECT EXISTS (SELECT 1 FROM broker.offering_filings WHERE document_ref=:key)
                OR EXISTS (SELECT 1 FROM broker.offerings WHERE disclosure_ref=:key)
            """)
        .param("key", key)
        .query(Boolean.class)
        .single();
  }
}
