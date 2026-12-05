package com.woncoin.broker.projectreview.repository;

import com.woncoin.broker.projectreview.dto.ProjectReviews.Document;
import com.woncoin.broker.projectreview.dto.ProjectReviews.DocumentType;
import com.woncoin.broker.projectreview.dto.ProjectReviews.Review;
import com.woncoin.broker.projectreview.dto.ProjectReviews.Status;
import com.woncoin.broker.projectreview.dto.ProjectReviews.Submitted;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class ProjectReviewRepository {
  private static final String FILTER = " WHERE CAST(:status AS text) IS NULL OR status=:status";
  private final JdbcClient jdbc;

  public boolean insert(Submitted input, Instant receivedAt) {
    int inserted =
        jdbc.sql(
                """
                INSERT INTO broker.project_reviews (id, external_project_id, company_id, received_at)
                VALUES (:id, :project, :company, :receivedAt) ON CONFLICT (id) DO NOTHING
                """)
            .param("id", input.reviewId())
            .param("project", input.projectId())
            .param("company", input.companyId())
            .param("receivedAt", Timestamp.from(receivedAt))
            .update();
    if (inserted == 0) return false;

    for (var document : input.documents()) {
      jdbc.sql(
              """
              INSERT INTO broker.review_document_refs
                (review_id, external_document_id, document_type, version, object_ref, checksum)
              VALUES (?, ?, ?, ?, ?, ?)
              """)
          .params(
              input.reviewId(),
              document.documentId(),
              document.documentType().name(),
              document.version(),
              document.objectRef(),
              document.checksum())
          .update();
    }
    return true;
  }

  public List<Review> list(Status status, int page, int size) {
    var rows =
        jdbc.sql(
                "SELECT id, external_project_id, status FROM broker.project_reviews"
                    + FILTER
                    + " ORDER BY received_at DESC NULLS LAST, id LIMIT :size OFFSET :offset")
            .param("status", status == null ? null : status.name())
            .param("size", size)
            .param("offset", (long) page * size)
            .query(this::header)
            .list();
    if (rows.isEmpty()) return List.of();
    var documents = documents(rows.stream().map(Header::id).toList());
    return rows.stream()
        .map(row -> row.review(documents.getOrDefault(row.id(), List.of())))
        .toList();
  }

  public long count(Status status) {
    return jdbc.sql("SELECT count(*) FROM broker.project_reviews" + FILTER)
        .param("status", status == null ? null : status.name())
        .query(Long.class)
        .single();
  }

  public Optional<Review> find(UUID id) {
    return jdbc.sql("SELECT id, external_project_id, status FROM broker.project_reviews WHERE id=?")
        .param(id)
        .query(this::header)
        .optional()
        .map(row -> row.review(documents(List.of(id)).getOrDefault(id, List.of())));
  }

  private Header header(ResultSet row, int index) throws SQLException {
    return new Header(
        row.getObject(1, UUID.class),
        row.getObject(2, UUID.class),
        Status.valueOf(row.getString(3)));
  }

  private Map<UUID, List<Document>> documents(List<UUID> ids) {
    Map<UUID, List<Document>> documents = new HashMap<>();
    jdbc.sql(
            """
            SELECT review_id, external_document_id, document_type, version, object_ref, checksum
            FROM broker.review_document_refs WHERE review_id IN (:ids)
            ORDER BY review_id, external_document_id
            """)
        .param("ids", ids)
        .query(
            (org.springframework.jdbc.core.RowCallbackHandler)
                row -> {
                  var type = row.getString(3);
                  var doc =
                      new Document(
                          row.getObject(2, UUID.class),
                          type == null ? null : DocumentType.valueOf(type),
                          row.getInt(4),
                          row.getString(5),
                          row.getString(6));
                  documents
                      .computeIfAbsent(row.getObject(1, UUID.class), ignored -> new ArrayList<>())
                      .add(doc);
                });
    return documents;
  }

  private record Header(UUID id, UUID projectId, Status status) {
    Review review(List<Document> docs) {
      return new Review(id, projectId, docs, status);
    }
  }
}
