package com.woncoin.issuer.company.repository;

import static org.assertj.core.api.Assertions.assertThat;

import com.woncoin.issuer.global.support.IntegrationTestSupport;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

class IssuerReviewColumnsMigrationTest extends IntegrationTestSupport {

  private static final String MIGRATION =
      "V20261203103310__add_issuer_review_and_created_at_columns.sql";

  @Autowired private JdbcTemplate issuerJdbc;

  @ParameterizedTest
  @CsvSource({
    "companies, review_reason, text, YES, ",
    "companies, status_changed_at, timestamp with time zone, NO, now()",
    "projects, created_at, timestamp with time zone, NO, now()"
  })
  void 새_컬럼의_타입_NULL_허용_기본값이_명세와_같다(
      String table, String column, String type, String nullable, String defaultValue) {
    // given
    String sql =
        "SELECT data_type, is_nullable, column_default FROM information_schema.columns"
            + " WHERE table_schema = 'issuer' AND table_name = ? AND column_name = ?";

    // when
    Map<String, Object> info = ADMIN_JDBC.queryForMap(sql, table, column);

    // then
    assertThat(info)
        .containsEntry("data_type", type)
        .containsEntry("is_nullable", nullable)
        .containsEntry("column_default", defaultValue);
  }

  @Test
  void 마이그레이션_전에_있던_행에는_새_컬럼의_기본값이_채워진다() throws Exception {
    // given
    String migration =
        Files.readString(migrationSqlDir().resolve(MIGRATION), StandardCharsets.UTF_8);
    String beforeMigration =
        "ALTER TABLE issuer.companies DROP COLUMN review_reason, DROP COLUMN status_changed_at;"
            + " ALTER TABLE issuer.projects DROP COLUMN created_at;"
            + " INSERT INTO issuer.companies (id, business_number, name, status)"
            + " VALUES ('00000000-0000-4000-8000-000000000001', '1234567890', '원코인', 'APPROVED');"
            + " INSERT INTO issuer.projects"
            + " (company_id, name, summary, funding_purpose, business_cost)"
            + " VALUES ('00000000-0000-4000-8000-000000000001', 'A', '요약', '목적', 1);";

    // when
    Object reviewReason;
    Timestamp statusChangedAt;
    Timestamp createdAt;
    Timestamp migratedAt;
    try (Connection connection = ADMIN_JDBC.getDataSource().getConnection()) {
      connection.setAutoCommit(false);
      try (Statement statement = connection.createStatement()) {
        statement.execute(beforeMigration);
        statement.execute(migration);
        try (ResultSet row =
            statement.executeQuery(
                "SELECT c.review_reason, c.status_changed_at, p.created_at, now()"
                    + " FROM issuer.companies c JOIN issuer.projects p ON p.company_id = c.id")) {
          assertThat(row.next()).isTrue();
          reviewReason = row.getObject(1);
          statusChangedAt = row.getTimestamp(2);
          createdAt = row.getTimestamp(3);
          migratedAt = row.getTimestamp(4);
        }
      } finally {
        connection.rollback();
      }
    }

    // then
    assertThat(reviewReason).isNull();
    assertThat(statusChangedAt).isNotNull().isEqualTo(migratedAt);
    assertThat(createdAt).isNotNull().isEqualTo(migratedAt);
  }

  @Test
  void issuer_계정은_새_컬럼을_생략하고_INSERT하면_기본값이_들어가고_SELECT할_수_있다() {
    // given
    UUID companyId =
        issuerJdbc.queryForObject(
            "INSERT INTO issuer.companies (business_number, name) VALUES ('1234567890', '원코인')"
                + " RETURNING id",
            UUID.class);

    // when
    issuerJdbc.update(
        "INSERT INTO issuer.projects (company_id, name, summary, funding_purpose, business_cost)"
            + " VALUES (?, 'A', '요약', '목적', 1)",
        companyId);

    // then
    Map<String, Object> row =
        issuerJdbc.queryForMap(
            "SELECT c.review_reason, c.status_changed_at, p.created_at"
                + " FROM issuer.companies c JOIN issuer.projects p ON p.company_id = c.id");
    assertThat(row.get("review_reason")).isNull();
    assertThat(row.get("status_changed_at")).isNotNull();
    assertThat(row.get("created_at")).isNotNull();
  }

  @Test
  void issuer_계정은_새_컬럼에_값을_지정해_INSERT하고_UPDATE할_수_있다() {
    // given
    Timestamp at = Timestamp.from(Instant.parse("2026-12-01T00:00:00Z"));
    Timestamp later = Timestamp.from(Instant.parse("2026-12-02T00:00:00Z"));
    UUID companyId =
        issuerJdbc.queryForObject(
            "INSERT INTO issuer.companies"
                + " (business_number, name, status, review_reason, status_changed_at)"
                + " VALUES ('1234567890', '원코인', 'REJECTED', '서류 미비', ?) RETURNING id",
            UUID.class,
            at);
    issuerJdbc.update(
        "INSERT INTO issuer.projects"
            + " (company_id, name, summary, funding_purpose, business_cost, created_at)"
            + " VALUES (?, 'A', '요약', '목적', 1, ?)",
        companyId,
        at);

    // when
    int updated =
        issuerJdbc.update(
            "UPDATE issuer.companies SET review_reason = '보완 완료', status_changed_at = ?"
                + " WHERE id = ?",
            later,
            companyId);

    // then
    assertThat(updated).isEqualTo(1);
    Map<String, Object> row =
        issuerJdbc.queryForMap(
            "SELECT c.review_reason, c.status_changed_at, p.created_at"
                + " FROM issuer.companies c JOIN issuer.projects p ON p.company_id = c.id");
    assertThat(row)
        .containsEntry("review_reason", "보완 완료")
        .containsEntry("status_changed_at", later)
        .containsEntry("created_at", at);
  }
}
