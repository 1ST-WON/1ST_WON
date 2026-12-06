package com.woncoin.broker.issuanceapplication.repository;

import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.ContractListSummary;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.ContractRequest;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.ContractResult;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.ContractVersion;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.DecidedEvent;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.Detail;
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
  private static final String OFFERING_ID =
      """
      (SELECT o.id FROM broker.offerings o
       WHERE o.application_id=a.id AND o.status<>'CANCELLED'
       ORDER BY o.id LIMIT 1) AS offering_id
      """;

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
                  (id, review_id, desired_quantity, desired_unit_price, requested_at,
                   desired_opens_at, desired_closes_at, desired_min_success_rate_bps, application_reason)
                SELECT :id, r.id, :quantity, :price, :at, :opensAt, :closesAt, :ratio, :reason
                FROM broker.project_reviews r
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
            .param("opensAt", timestamp(input.desiredOpensAt()))
            .param("closesAt", timestamp(input.desiredClosesAt()))
            .param("ratio", input.desiredMinSuccessRateBps())
            .param(
                "reason",
                input.applicationReason() == null ? null : input.applicationReason().strip())
            .update()
        == 1;
  }

  public List<ListItem> list(Status status, int page, int size) {
    return jdbc.sql(
            """
            SELECT a.id, r.external_project_id, a.status, a.requested_at,
                   o.id AS offering_id, o.title,
                   c.id AS contract_id, c.status AS contract_status, c.accepted_at
            """
                + JOIN
                + """
                LEFT JOIN LATERAL (
                  SELECT id, title FROM broker.offerings
                  WHERE application_id=a.id AND status<>'CANCELLED' ORDER BY id LIMIT 1
                ) o ON true
                LEFT JOIN LATERAL (
                  SELECT id, status, accepted_at FROM broker.investment_contracts
                  WHERE application_id=a.id ORDER BY version DESC LIMIT 1
                ) c ON true
                """
                + FILTER
                + " ORDER BY a.requested_at DESC NULLS LAST, a.id LIMIT :size OFFSET :offset")
        .param("status", status == null ? null : status.name())
        .param("size", size)
        .param("offset", (long) page * size)
        .query((row, index) -> {
          UUID contractId = row.getObject("contract_id", UUID.class);
          return new ListItem(
              row.getObject("id", UUID.class),
              row.getObject("external_project_id", UUID.class),
              Status.valueOf(row.getString("status")),
              row.getObject("offering_id", UUID.class),
              row.getString("title"),
              instant(row, "requested_at"),
              contractId == null
                  ? null
                  : new ContractListSummary(
                      contractId, row.getString("contract_status"), instant(row, "accepted_at")));
        })
        .list();
  }

  public long count(Status status) {
    return jdbc.sql("SELECT count(*) " + JOIN + FILTER)
        .param("status", status == null ? null : status.name())
        .query(Long.class)
        .single();
  }

  public Optional<Detail> findDetail(UUID id) {
    return jdbc.sql(
            """
            SELECT a.id, r.external_project_id, a.review_id, a.status, a.desired_quantity,
                   a.desired_unit_price, a.requested_at, a.decided_at, a.decision_reason,
                   a.desired_opens_at, a.desired_closes_at, a.desired_min_success_rate_bps,
                   a.application_reason,
            """
                + OFFERING_ID
                + JOIN
                + " WHERE a.id=:id")
        .param("id", id)
        .query((row, index) ->
            new Detail(
                row.getObject("id", UUID.class),
                row.getObject("external_project_id", UUID.class),
                row.getObject("review_id", UUID.class),
                Status.valueOf(row.getString("status")),
                row.getObject("offering_id", UUID.class),
                row.getBigDecimal("desired_quantity").toPlainString(),
                row.getBigDecimal("desired_unit_price").toPlainString(),
                instant(row, "requested_at"),
                instant(row, "decided_at"),
                row.getString("decision_reason"),
                instant(row, "desired_opens_at"),
                instant(row, "desired_closes_at"),
                row.getObject("desired_min_success_rate_bps", Integer.class),
                row.getString("application_reason")))
        .optional();
  }

  private static Timestamp timestamp(Instant value) {
    return value == null ? null : Timestamp.from(value);
  }

  private static Instant instant(ResultSet row, String column) throws SQLException {
    Timestamp value = row.getTimestamp(column);
    return value == null ? null : value.toInstant();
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

  public List<ContractVersion> contracts(UUID applicationId) {
    return jdbc.sql(
            """
            SELECT id, status, version, accepted_at, contract_document_id IS NOT NULL, terms
            FROM broker.investment_contracts WHERE application_id=:id
            ORDER BY version DESC
            """)
        .param("id", applicationId)
        .query((row, index) ->
            new ContractVersion(
                row.getObject(1, UUID.class),
                row.getString(2),
                row.getInt(3),
                instant(row, "accepted_at"),
                row.getBoolean(5),
                row.getString(6)))
        .list();
  }

  public boolean hasDocument(UUID applicationId, UUID documentId) {
    return jdbc.sql(
            "SELECT EXISTS (SELECT 1 FROM broker.investment_contract_documents WHERE application_id=? AND id=?)")
        .params(applicationId, documentId)
        .query(Boolean.class)
        .single();
  }

  public void insertDocument(UUID applicationId, UUID documentId, String key) {
    jdbc.sql(
            "INSERT INTO broker.investment_contract_documents (id, application_id, object_ref) VALUES (?,?,?)")
        .params(documentId, applicationId, key)
        .update();
  }

  public boolean referencesDocument(String key) {
    return jdbc.sql(
            "SELECT EXISTS (SELECT 1 FROM broker.investment_contract_documents WHERE object_ref=?)")
        .param(key)
        .query(Boolean.class)
        .single();
  }

  public Optional<String> contractPdf(UUID applicationId, UUID contractId) {
    return jdbc.sql(
            """
            SELECT d.object_ref FROM broker.investment_contracts c
            JOIN broker.investment_contract_documents d ON d.id=c.contract_document_id
            WHERE c.application_id=? AND c.id=?
            """)
        .params(applicationId, contractId)
        .query(String.class)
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
            INSERT INTO broker.investment_contracts
              (application_id, version, terms_ref, terms, contract_document_id)
            VALUES (:id, :version, :ref, :terms, :documentId) RETURNING id,status,version
            """)
        .param("id", id)
        .param("version", input.termsVersion())
        .param("ref", input.contractDocumentId().toString())
        .param("terms", input.terms())
        .param("documentId", input.contractDocumentId())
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
