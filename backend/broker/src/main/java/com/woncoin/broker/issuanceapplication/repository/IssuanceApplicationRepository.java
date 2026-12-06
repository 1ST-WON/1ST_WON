package com.woncoin.broker.issuanceapplication.repository;

import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.ContractRequest;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.ContractResult;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.DecidedEvent;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.Item;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.ListItem;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.Status;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.Submitted;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class IssuanceApplicationRepository {
  private static final String JOIN =
      """
      FROM broker.issuance_applications a
      JOIN broker.project_reviews r ON r.id=a.review_id
      """;
  private static final String SELECT = "SELECT a.id, r.external_project_id, a.status " + JOIN;
  private static final String FILTER = " WHERE CAST(:status AS text) IS NULL OR a.status=:status";

  private final JdbcClient jdbc;

  private void lockProject(UUID projectId) {
    jdbc.sql("SELECT pg_advisory_xact_lock(hashtextextended(:key, 0))")
        .param("key", "issuance-application:" + projectId)
        .query((r, i) -> true)
        .single();
  }

  public boolean receive(Submitted input, Instant at) {
    lockProject(input.projectId());
    return jdbc.sql(
                """
                INSERT INTO broker.issuance_applications
                  (id, review_id, desired_quantity, desired_unit_price, requested_at)
                SELECT :id, r.id, :quantity, :price, :at FROM broker.project_reviews r
                WHERE r.id=:review AND r.external_project_id=:project AND r.company_id=:company
                  AND r.status='APPROVED'
                  AND NOT EXISTS (
                    SELECT 1 FROM broker.issuance_applications a
                    JOIN broker.project_reviews existing ON existing.id=a.review_id
                    WHERE existing.external_project_id=:project
                      AND a.status NOT IN ('REJECTED', 'CANCELLED')
                  )
                ON CONFLICT (id) DO NOTHING
                """)
            .param("id", input.applicationId())
            .param("review", input.reviewId())
            .param("project", input.projectId())
            .param("company", input.companyId())
            .param("quantity", new BigDecimal(input.desiredQuantity()))
            .param("price", new BigDecimal(input.desiredUnitPrice()))
            .param("at", Timestamp.from(at))
            .update()
        == 1;
  }

  public List<ListItem> list(Status status, int page, int size) {
    return jdbc.sql(
            """
            SELECT a.id, r.external_project_id, a.status, (
              SELECT o.id FROM broker.offerings o
              WHERE o.application_id=a.id AND o.status<>'CANCELLED'
              ORDER BY o.id LIMIT 1
            ) AS offering_id
            """
                + JOIN
                + FILTER
                + " ORDER BY a.requested_at DESC NULLS LAST, a.id LIMIT :size OFFSET :offset")
        .param("status", status == null ? null : status.name())
        .param("size", size)
        .param("offset", (long) page * size)
        .query((row, index) ->
            new ListItem(
                row.getObject("id", UUID.class), row.getObject("external_project_id", UUID.class),
                Status.valueOf(row.getString("status")), row.getObject("offering_id", UUID.class)))
        .list();
  }

  public long count(Status status) {
    return jdbc.sql("SELECT count(*) " + JOIN + FILTER)
        .param("status", status == null ? null : status.name())
        .query(Long.class)
        .single();
  }

  public Optional<Item> lock(UUID id) {
    return jdbc.sql(SELECT + " WHERE a.id=:id FOR UPDATE OF a")
        .param("id", id)
        .query(this::item)
        .optional();
  }

  public void decide(DecidedEvent decision, long actor) {
    jdbc.sql(
            """
            UPDATE broker.issuance_applications
            SET status=:status, decision_reason=:reason, decided_at=:at, decided_by=:actor
            WHERE id=:id
            """)
        .param("status", decision.decision().name())
        .param("reason", decision.reason())
        .param("at", Timestamp.from(decision.decidedAt()))
        .param("actor", actor)
        .param("id", decision.applicationId())
        .update();
  }

  public Optional<Item> lockCurrent(UUID projectId) {
    lockProject(projectId);
    return jdbc.sql(
            SELECT
                + " WHERE r.external_project_id=:project"
                + " ORDER BY a.created_at DESC, a.id LIMIT 1 FOR UPDATE OF a")
        .param("project", projectId)
        .query(this::item)
        .optional();
  }

  public void acceptContract(UUID id, long actor, Instant at) {
    jdbc.sql(
            """
            UPDATE broker.investment_contracts
            SET status='ACCEPTED', accepted_by=:actor, accepted_at=:at WHERE id=:id
            """)
        .param("actor", actor)
        .param("at", Timestamp.from(at))
        .param("id", id)
        .update();
  }

  public void rejectContract(UUID id, long actor, Instant at, String reason) {
    jdbc.sql(
            """
            UPDATE broker.investment_contracts
            SET status='REJECTED', rejected_by=:actor, rejected_at=:at, rejection_reason=:reason
            WHERE id=:id
            """)
        .param("actor", actor)
        .param("at", Timestamp.from(at))
        .param("reason", reason)
        .param("id", id)
        .update();
  }

  public void cancel(UUID id) {
    jdbc.sql("UPDATE broker.issuance_applications SET status='CANCELLED' WHERE id=:id")
        .param("id", id)
        .update();
  }

  public Optional<ContractResult> latestContract(UUID applicationId) {
    return jdbc.sql(
            """
            SELECT id, status, version FROM broker.investment_contracts
            WHERE application_id=:id ORDER BY version DESC LIMIT 1
            """)
        .param("id", applicationId)
        .query(this::contract)
        .optional();
  }

  public ContractResult registerContract(UUID id, ContractRequest input) {
    jdbc.sql(
            """
            UPDATE broker.investment_contracts SET status='SUPERSEDED'
            WHERE application_id=:id AND status='PROPOSED'
            """)
        .param("id", id)
        .update();
    return jdbc.sql(
            """
            INSERT INTO broker.investment_contracts (application_id, version, terms_ref, terms)
            VALUES (:id, :version, :ref, :terms) RETURNING id,status,version
            """)
        .param("id", id)
        .param("version", input.termsVersion())
        .param("ref", input.contractDocumentId().toString())
        .param("terms", input.terms())
        .query(this::contract)
        .single();
  }

  private ContractResult contract(ResultSet row, int index) throws SQLException {
    return new ContractResult(row.getObject(1, UUID.class), row.getString(2), row.getInt(3));
  }

  private Item item(ResultSet row, int index) throws SQLException {
    return new Item(
        row.getObject(1, UUID.class),
        row.getObject(2, UUID.class),
        Status.valueOf(row.getString(3)));
  }
}
