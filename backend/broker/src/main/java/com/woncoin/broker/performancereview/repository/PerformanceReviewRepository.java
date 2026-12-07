package com.woncoin.broker.performancereview.repository;

import com.woncoin.broker.performancereview.dto.PerformanceReviews.Detail;
import com.woncoin.broker.performancereview.dto.PerformanceReviews.Item;
import com.woncoin.broker.performancereview.dto.PerformanceReviews.Status;
import com.woncoin.broker.performancereview.dto.PerformanceReviews.Submitted;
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
public class PerformanceReviewRepository {
  private static final String TABLE = " FROM broker.performance_reports ";
  private static final String PROJECTION =
      """
      SELECT performance_reports.*,
        (SELECT s.name FROM broker.securities s WHERE s.id=performance_reports.security_id) AS product_name
      """;
  private static final String FILTER =
      " WHERE CAST(:status AS text) IS NULL OR review_status=:status ";

  private final JdbcClient jdbc;

  public boolean receive(Submitted report) {
    int made =
        jdbc.sql(
                """
                INSERT INTO broker.performance_reports
                  (id, external_project_id, company_id, security_id, period_start, period_end, summary, submitted_at)
                SELECT :id, r.external_project_id, r.company_id, s.id, :start, :end, :summary, :submitted
                FROM broker.securities s
                JOIN broker.offerings o ON o.id=s.offering_id
                JOIN broker.issuance_applications a ON a.id=o.application_id
                JOIN broker.project_reviews r ON r.id=a.review_id
                WHERE s.id=:security AND r.external_project_id=:project AND r.company_id=:company
                  AND EXISTS (SELECT 1 FROM broker.initial_issuances i
                              WHERE i.security_id=s.id AND i.status='COMPLETED' AND i.ledger_status='APPLIED')
                ON CONFLICT (id) DO NOTHING
                """)
            .param("id", report.reportId())
            .param("security", report.securityId())
            .param("project", report.projectId())
            .param("company", report.companyId())
            .param("start", report.periodStart())
            .param("end", report.periodEnd())
            .param("summary", report.summary())
            .param("submitted", utc(report.submittedAt()))
            .update();
    if (made == 0) {
      return false;
    }
    for (var document : report.documents()) {
      jdbc.sql(
              """
              INSERT INTO broker.report_document_refs
                (report_id, external_document_id, document_type, version, object_ref, checksum)
              VALUES (:report, :document, :type, :version, :ref, :checksum)
              """)
          .param("report", report.reportId())
          .param("document", document.documentId())
          .param("type", document.documentType().name())
          .param("version", document.version())
          .param("ref", document.objectRef())
          .param("checksum", document.checksum())
          .update();
    }
    return true;
  }

  public List<Item> list(Status status, int page, int size) {
    return jdbc.sql(
            PROJECTION
                + TABLE
                + FILTER
                + "ORDER BY submitted_at DESC, id LIMIT :size OFFSET :offset")
        .param("status", status == null ? null : status.name())
        .param("size", size)
        .param("offset", (long) page * size)
        .query(this::item)
        .list();
  }

  public long count(Status status) {
    return jdbc.sql("SELECT count(*)" + TABLE + FILTER)
        .param("status", status == null ? null : status.name())
        .query(Long.class)
        .single();
  }

  public Optional<Detail> detail(UUID id) {
    var report =
        jdbc.sql(
                PROJECTION
                    + ", EXISTS (SELECT 1 FROM broker.distribution_rounds d "
                    + "WHERE d.report_id=performance_reports.id) AS distribution_created"
                    + TABLE
                    + "WHERE id=:id")
            .param("id", id)
            .query((row, index) ->
                new Detail(
                    item(row, index),
                    row.getString("summary"),
                    List.of(),
                    row.getBoolean("distribution_created")))
            .optional();
    return report.map(detail ->
        new Detail(
            detail.report(),
            detail.summary(),
            jdbc.sql(
                    """
                    SELECT external_document_id FROM broker.report_document_refs
                    WHERE report_id=:id ORDER BY external_document_id
                    """)
                .param("id", id)
                .query(UUID.class)
                .list(),
            detail.distributionCreated()));
  }

  public Optional<Status> lock(UUID id) {
    return jdbc.sql("SELECT review_status" + TABLE + "WHERE id=:id FOR UPDATE")
        .param("id", id)
        .query((row, index) -> Status.valueOf(row.getString(1)))
        .optional();
  }

  public void decide(UUID id, long actor, Status status, String reason, Instant at) {
    jdbc.sql(
            """
            UPDATE broker.performance_reports
            SET review_status=:status, reason=:reason, decided_at=:at, decided_by=:actor
            WHERE id=:id
            """)
        .param("id", id)
        .param("actor", actor)
        .param("status", status.name())
        .param("reason", reason)
        .param("at", utc(at))
        .update();
  }

  private Item item(ResultSet row, int index) throws SQLException {
    var decided = row.getObject("decided_at", OffsetDateTime.class);
    return new Item(
        row.getObject("id", UUID.class),
        row.getObject("external_project_id", UUID.class),
        row.getObject("company_id", UUID.class),
        row.getObject("security_id", UUID.class),
        Status.valueOf(row.getString("review_status")),
        row.getObject("period_start", LocalDate.class),
        row.getObject("period_end", LocalDate.class),
        row.getObject("submitted_at", OffsetDateTime.class).toInstant(),
        decided == null ? null : decided.toInstant(),
        row.getString("reason"),
        row.getString("product_name"));
  }

  private static OffsetDateTime utc(Instant at) {
    return at.atOffset(ZoneOffset.UTC);
  }
}
