package com.woncoin.broker.offering.repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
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
             o.target_quantity, o.unit_price, o.subscription_limit, o.margin_rate_bps,
             o.opens_at, o.closes_at, o.risk_summary, o.published_at,
             o.disclosure_version, o.disclosure_registered_at,
             f.id AS filing_id, f.external_reference, f.submitted_at, f.effective_at, f.document_ref
      """
          + FROM
          + """
          LEFT JOIN LATERAL (
            SELECT id, external_reference, submitted_at, effective_at, document_ref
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
      String targetQuantity,
      String unitPrice,
      String subscriptionLimit,
      int marginRateBps,
      Instant opensAt,
      Instant closesAt,
      String riskSummary,
      Instant publishedAt,
      int disclosureVersion,
      Instant disclosureAt,
      UUID filingId,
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
        row.getBigDecimal("target_quantity").toPlainString(),
        row.getBigDecimal("unit_price").toPlainString(),
        row.getBigDecimal("subscription_limit").toPlainString(),
        row.getInt("margin_rate_bps"),
        instant(row, "opens_at"),
        instant(row, "closes_at"),
        row.getString("risk_summary"),
        instant(row, "published_at"),
        row.getInt("disclosure_version"),
        instant(row, "disclosure_registered_at"),
        row.getObject("filing_id", UUID.class),
        row.getString("external_reference"),
        instant(row, "submitted_at"),
        instant(row, "effective_at"),
        row.getString("document_ref") != null);
  }

  private static Instant instant(ResultSet row, String column) throws SQLException {
    var timestamp = row.getObject(column, OffsetDateTime.class);
    return timestamp == null ? null : timestamp.toInstant();
  }

  public long submitFiling(UUID id, Map<String, String> keys, Instant at) {
    UUID filing =
        jdbc.sql(
                """
                INSERT INTO broker.offering_filings
                  (offering_id, external_reference, decision, effective_at, submitted_at, document_ref)
                VALUES (:id, :reference, 'APPROVED', :at, :at, :key)
                RETURNING id
                """)
            .param("id", id)
            .param("reference", "MOCK-" + UUID.randomUUID())
            .param("at", OffsetDateTime.ofInstant(at, ZoneOffset.UTC))
            .param("key", keys.get("FILING"))
            .query(UUID.class)
            .single();
    keys.forEach((type, key) ->
        jdbc.sql(
                """
                INSERT INTO broker.offering_filing_attachments (filing_id, document_type, document_ref)
                VALUES (:id, :type, :key)
                """)
            .param("id", filing)
            .param("type", type)
            .param("key", key)
            .update());
    return jdbc.sql(
            """
            UPDATE broker.offerings SET status='FILING_APPROVED', disclosure_ref=:key,
                disclosure_registered_at=:at, disclosure_version=disclosure_version+1, version=version+1
            WHERE id=:id RETURNING version
            """)
        .param("id", id)
        .param("key", keys.get("DISCLOSURE"))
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

  public List<String> attachmentTypes(UUID filingId) {
    return jdbc.sql(
            """
            SELECT document_type FROM broker.offering_filing_attachments WHERE filing_id=:id
            ORDER BY CASE document_type WHEN 'FILING' THEN 1 WHEN 'DISCLOSURE' THEN 2 ELSE 3 END
            """)
        .param("id", filingId)
        .query(String.class)
        .list();
  }

  public Optional<String> attachment(UUID filingId, String type) {
    return jdbc.sql(
            """
            SELECT document_ref FROM broker.offering_filing_attachments
            WHERE filing_id=:id AND document_type=:type
            """)
        .param("id", filingId)
        .param("type", type)
        .query(String.class)
        .optional();
  }

  public record PublicDisclosure(String key, int version) {}

  public Optional<PublicDisclosure> publicDisclosureDocument(UUID id) {
    return jdbc.sql(
            """
            SELECT o.disclosure_ref, o.disclosure_version FROM broker.offerings o
            WHERE o.id=:id AND o.disclosure_registered_at IS NOT NULL
              AND o.published_at IS NOT NULL
              AND EXISTS (
                SELECT 1 FROM broker.offering_filings f
                WHERE f.offering_id=o.id AND f.decision='APPROVED'
                  AND (
                    EXISTS (SELECT 1 FROM broker.offering_filing_attachments a
                            WHERE a.filing_id=f.id AND a.document_type='DISCLOSURE'
                              AND a.document_ref=o.disclosure_ref)
                    OR (f.document_ref=o.disclosure_ref AND NOT EXISTS (
                      SELECT 1 FROM broker.offering_filing_attachments a WHERE a.filing_id=f.id
                    ))
                  )
              )
            """)
        .param("id", id)
        .query((row, index) -> new PublicDisclosure(row.getString(1), row.getInt(2)))
        .optional();
  }

  public boolean references(String key) {
    return jdbc.sql(
            """
            SELECT EXISTS (SELECT 1 FROM broker.offering_filings WHERE document_ref=:key)
                OR EXISTS (SELECT 1 FROM broker.offerings WHERE disclosure_ref=:key)
                OR EXISTS (SELECT 1 FROM broker.offering_filing_attachments WHERE document_ref=:key)
            """)
        .param("key", key)
        .query(Boolean.class)
        .single();
  }
}
