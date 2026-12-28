package com.woncoin.broker.projectreview.repository;

import com.woncoin.broker.projectreview.dto.ProjectReviews.Document;
import com.woncoin.broker.projectreview.dto.ProjectReviews.DocumentType;
import com.woncoin.broker.projectreview.dto.ProjectReviews.Review;
import com.woncoin.broker.projectreview.dto.ProjectReviews.ReviewAction;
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
  private static final String FILTER =
      """
       WHERE (CAST(:status AS text) IS NULL OR status=:status)
       AND CASE WHEN EXISTS (
         SELECT 1 FROM broker.institutions WHERE institution_code = 'SHOWCASE-V1'
       ) THEN
         CASE (SELECT login_id FROM broker.users WHERE id = :staffId)
           WHEN 'test01' THEN status = 'RECEIVED' AND pending_status IS NULL
             AND external_project_id::text LIKE 'ad210004-0000-4000-8000-00000000%'
           WHEN 'staff01' THEN status = 'RECEIVED' AND pending_status IS NULL
             AND external_project_id::text LIKE 'ad220004-0000-4000-8000-00000000%'
           ELSE TRUE
         END
       ELSE TRUE END
      """;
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
    saveDocuments(input);
    return true;
  }

  // Issuer가 보완 요청을 반영하고 사장님이 바로 보완을 낸 경우, Broker 상태 반영이 아직이어도 받는다.
  public boolean resubmit(Submitted input, Instant receivedAt) {
    int updated =
        jdbc.sql(
                """
                UPDATE broker.project_reviews
                SET status='RECEIVED', pending_status=NULL, received_at=:at
                WHERE id=:id AND external_project_id=:project AND company_id=:company
                  AND (status='SUPPLEMENT_REQUIRED'
                    OR (status='RECEIVED' AND pending_status='SUPPLEMENT_REQUIRED'))
                  AND received_at<:at
                """)
            .param("id", input.reviewId())
            .param("project", input.projectId())
            .param("company", input.companyId())
            .param("at", Timestamp.from(receivedAt))
            .update();
    if (updated == 0) return false;
    saveDocuments(input);
    return true;
  }

  private void saveDocuments(Submitted input) {
    for (var document : input.documents()) {
      jdbc.sql(
              """
              INSERT INTO broker.review_document_refs
                (review_id, external_document_id, document_type, version, object_ref, checksum)
              VALUES (?, ?, ?, ?, ?, ?)
              ON CONFLICT (review_id, external_document_id) DO NOTHING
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
  }

  public Optional<Locked> lock(UUID id) {
    return jdbc.sql(
            "SELECT status, pending_status FROM broker.project_reviews WHERE id=? FOR UPDATE")
        .param(id)
        .query(
            (row, index) -> new Locked(Status.valueOf(row.getString(1)), row.getString(2) != null))
        .optional();
  }

  public record Locked(Status status, boolean decisionPending) {}

  public Transition recordAction(
      UUID id,
      long actor,
      String action,
      Status status,
      String reason,
      String missingTypes,
      Instant at) {
    jdbc.sql(
            """
            INSERT INTO broker.review_actions
              (review_id, staff_id, action_type, reason, missing_document_types, occurred_at)
            VALUES (:id, :actor, :action, :reason, CAST(:types AS jsonb), :at)
            """)
        .param("id", id)
        .param("actor", actor)
        .param("action", action)
        .param("reason", reason)
        .param("types", missingTypes)
        .param("at", Timestamp.from(at))
        .update();
    return jdbc.sql(
            """
            UPDATE broker.project_reviews
            SET pending_status=:status, status_sequence=status_sequence+1
            WHERE id=:id RETURNING external_project_id, status_sequence
            """)
        .param("status", status.name())
        .param("id", id)
        .query((row, index) -> new Transition(row.getObject(1, UUID.class), row.getLong(2)))
        .single();
  }

  public record Transition(UUID projectId, long sequence) {}

  // Issuer가 결정을 받은 뒤에만 심사 상태를 바꾼다. 같은 순번을 다시 반영해도, 보완 재접수가 먼저 처리했어도 바뀌는 행이 없다.
  public boolean applyPending(UUID id, long sequence) {
    return jdbc.sql(
                """
                UPDATE broker.project_reviews SET status=pending_status, pending_status=NULL
                WHERE id=:id AND status_sequence=:sequence AND pending_status IS NOT NULL
                """)
            .param("id", id)
            .param("sequence", sequence)
            .update()
        > 0;
  }

  public List<Review> list(long staffId, Status status, int page, int size) {
    var rows =
        jdbc.sql(
                "SELECT id, external_project_id, status, received_at FROM broker.project_reviews"
                    + FILTER
                    + " ORDER BY received_at DESC NULLS LAST, id LIMIT :size OFFSET :offset")
            .param("status", status == null ? null : status.name())
            .param("staffId", staffId)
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

  public long count(long staffId, Status status) {
    return jdbc.sql("SELECT count(*) FROM broker.project_reviews" + FILTER)
        .param("status", status == null ? null : status.name())
        .param("staffId", staffId)
        .query(Long.class)
        .single();
  }

  public List<ReviewAction> history(UUID id) {
    return jdbc.sql(
            """
            SELECT action_type, reason, occurred_at FROM broker.review_actions
            WHERE review_id=? ORDER BY occurred_at DESC, id
            """)
        .param(id)
        .query((row, index) ->
            new ReviewAction(row.getString(1), row.getString(2), row.getTimestamp(3).toInstant()))
        .list();
  }

  public Optional<ReviewState> find(UUID id) {
    return jdbc.sql(
            """
            SELECT id, external_project_id, status, received_at, pending_status IS NOT NULL
            FROM broker.project_reviews WHERE id=?
            """)
        .param(id)
        .query((row, index) -> new DetailHeader(header(row, index), row.getBoolean(5)))
        .optional()
        .map(row ->
            new ReviewState(
                row.header().review(documents(List.of(id)).getOrDefault(id, List.of())),
                row.decisionPending()));
  }

  public record ReviewState(Review review, boolean decisionPending) {}

  private record DetailHeader(Header header, boolean decisionPending) {}

  private Header header(ResultSet row, int index) throws SQLException {
    Timestamp receivedAt = row.getTimestamp(4);
    return new Header(
        row.getObject(1, UUID.class),
        row.getObject(2, UUID.class),
        Status.valueOf(row.getString(3)),
        receivedAt == null ? null : receivedAt.toInstant());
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

  private record Header(UUID id, UUID projectId, Status status, Instant receivedAt) {
    Review review(List<Document> docs) {
      return new Review(id, projectId, docs, status, receivedAt);
    }
  }
}
