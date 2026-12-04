package com.woncoin.issuer.global.outbox;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.woncoin.issuer.global.support.IntegrationTestSupport;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;

class OutboxRetryMigrationTest extends IntegrationTestSupport {

  @Autowired private JdbcTemplate issuerJdbc;

  @ParameterizedTest
  @CsvSource({
    "integration_outboxes, attempt_count, integer, NO, 0",
    "integration_outboxes, next_attempt_at, timestamp with time zone, NO, now()",
    "integration_outboxes, last_error_code, text, YES, ",
    "projects, current_review_id, uuid, YES, ",
    "projects, current_review_sequence, bigint, NO, 0"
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
  void 옛_버전_앱처럼_새_컬럼_없이_넣어도_재시도_값이_기본값으로_채워진다() {
    // given
    String insert =
        "INSERT INTO issuer.integration_outboxes (event_type, aggregate_id, payload)"
            + " VALUES ('TEST', 'a', '{}') RETURNING id";

    // when
    Object id = issuerJdbc.queryForObject(insert, Object.class);

    // then
    Map<String, Object> row =
        issuerJdbc.queryForMap(
            "SELECT status, attempt_count, last_error_code, next_attempt_at <= now() AS due"
                + " FROM issuer.integration_outboxes WHERE id = ?",
            id);
    assertThat(row)
        .containsEntry("status", "PENDING")
        .containsEntry("attempt_count", 0)
        .containsEntry("last_error_code", null)
        .containsEntry("due", true);
  }

  @Test
  void 전달_순번은_자동_증가_bigint이고_직접_넣을_수_없다() {
    // given
    String sql =
        "SELECT data_type, is_nullable, is_identity, identity_generation"
            + " FROM information_schema.columns WHERE table_schema = 'issuer'"
            + " AND table_name = 'integration_outboxes' AND column_name = 'delivery_order'";

    // when
    Map<String, Object> info = ADMIN_JDBC.queryForMap(sql);

    // then
    assertThat(info)
        .containsEntry("data_type", "bigint")
        .containsEntry("is_nullable", "NO")
        .containsEntry("is_identity", "YES")
        .containsEntry("identity_generation", "ALWAYS");
    assertThatThrownBy(() ->
            issuerJdbc.update(
                "INSERT INTO issuer.integration_outboxes"
                    + " (event_type, aggregate_id, payload, delivery_order) VALUES ('TEST', 'a', '{}', 1)"))
        .isInstanceOf(DataAccessException.class);
  }

  @Test
  void 옛_버전_앱처럼_전달_순번_없이_넣어도_저장_순서대로_번호가_붙는다() {
    // given
    String insert =
        "INSERT INTO issuer.integration_outboxes (event_type, aggregate_id, payload)"
            + " VALUES ('TEST', 'a', '{}') RETURNING delivery_order";

    // when
    Long first = issuerJdbc.queryForObject(insert, Long.class);
    Long second = issuerJdbc.queryForObject(insert, Long.class);

    // then
    assertThat(first).isNotNull();
    assertThat(second).isGreaterThan(first);
  }

  @Test
  void 결과_순번은_음수가_될_수_없다() {
    // given
    UUID company =
        ADMIN_JDBC.queryForObject(
            "INSERT INTO issuer.companies (business_number, name) VALUES ('1234567890', '원코인')"
                + " RETURNING id",
            UUID.class);
    UUID project =
        ADMIN_JDBC.queryForObject(
            "INSERT INTO issuer.projects (company_id, name, summary, funding_purpose, business_cost)"
                + " VALUES (?, 'A', '요약', '목적', 1) RETURNING id",
            UUID.class,
            company);

    // when
    // then
    assertThatThrownBy(() ->
            issuerJdbc.update(
                "UPDATE issuer.projects SET current_review_sequence = -1 WHERE id = ?", project))
        .isInstanceOf(DataIntegrityViolationException.class);
  }

  @Test
  void 앱_계정이_FAILED로_바꿀_수_있고_FAILED에는_전달_시각이_없다() {
    // given
    Object id =
        issuerJdbc.queryForObject(
            "INSERT INTO issuer.integration_outboxes (event_type, aggregate_id, payload)"
                + " VALUES ('TEST', 'a', '{}') RETURNING id",
            Object.class);

    // when
    int updated =
        issuerJdbc.update(
            "UPDATE issuer.integration_outboxes"
                + " SET status = 'FAILED', attempt_count = 10, last_error_code = 'HTTP_503'"
                + " WHERE id = ?",
            id);

    // then
    assertThat(updated).isEqualTo(1);
    assertThatThrownBy(() ->
            issuerJdbc.update(
                "UPDATE issuer.integration_outboxes SET delivered_at = now() WHERE id = ?", id))
        .isInstanceOf(DataIntegrityViolationException.class);
  }

  @ParameterizedTest
  @ValueSource(strings = {"status = 'SENT'", "attempt_count = -1", "status = 'DELIVERED'"})
  void 허용되지_않는_상태_음수_횟수_전달_시각_없는_DELIVERED는_거절된다(String change) {
    // given
    Object id =
        issuerJdbc.queryForObject(
            "INSERT INTO issuer.integration_outboxes (event_type, aggregate_id, payload)"
                + " VALUES ('TEST', 'a', '{}') RETURNING id",
            Object.class);

    // when
    // then
    assertThatThrownBy(() ->
            issuerJdbc.update(
                "UPDATE issuer.integration_outboxes SET " + change + " WHERE id = ?", id))
        .isInstanceOf(DataIntegrityViolationException.class);
  }

  // shedlock은 테스트마다 비우지 않아 고유한 잠금 이름으로 확인하고 지운다.
  @Test
  void 앱_계정이_shedlock을_읽고_쓰고_고칠_수_있다() {
    // given
    String name = "migration-test-" + UUID.randomUUID();
    String insert =
        "INSERT INTO issuer.shedlock (name, lock_until, locked_at, locked_by)"
            + " VALUES (?, now(), now(), 'test')";

    // when
    int updated;
    try {
      issuerJdbc.update(insert, name);
      updated =
          issuerJdbc.update("UPDATE issuer.shedlock SET locked_by = 'other' WHERE name = ?", name);
    } finally {
      ADMIN_JDBC.update("DELETE FROM issuer.shedlock WHERE name = ?", name);
    }

    // then
    assertThat(updated).isEqualTo(1);
  }
}
