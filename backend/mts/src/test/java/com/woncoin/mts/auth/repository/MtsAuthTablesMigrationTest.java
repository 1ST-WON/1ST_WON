package com.woncoin.mts.auth.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;

import com.woncoin.mts.global.support.IntegrationTestSupport;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.stream.Stream;
import org.flywaydb.core.api.MigrationInfo;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

class MtsAuthTablesMigrationTest extends IntegrationTestSupport {

  private static final String INSERT_USER =
      "INSERT INTO mts.users (login_id, role, status, password_hash) VALUES (?, ?, ?, ?)";
  private static final String INSERT_INVESTOR =
      "INSERT INTO mts.investors (user_id, customer_code, name, status) VALUES (?, ?, ?, ?)";

  @Autowired private JdbcTemplate mtsJdbc;

  @Test
  void infra의_마이그레이션이_모두_성공으로_적용되고_검증을_통과한다() throws IOException {
    // given
    long sqlFileCount;
    try (Stream<Path> files = Files.list(migrationSqlDir())) {
      sqlFileCount = files.filter(file -> file.getFileName().toString().startsWith("V")).count();
    }

    // when
    MigrationInfo[] applied = FLYWAY.info().applied();

    // then
    assertThat(applied).hasSize((int) sqlFileCount);
    assertThat(Arrays.stream(applied))
        .allMatch(info -> info.getState().isApplied() && !info.getState().isFailed());
    assertThat(FLYWAY.info().pending()).isEmpty();
    assertThat(FLYWAY.validateWithResult().validationSuccessful).isTrue();
  }

  @Test
  void 마이그레이션만_적용하면_users와_investors는_비어_있다() {
    // given
    long users = MTS_USERS_AFTER_MIGRATE;

    // when
    long investors = MTS_INVESTORS_AFTER_MIGRATE;

    // then
    assertThat(users).isZero();
    assertThat(investors).isZero();
  }

  @Test
  void 같은_login_id를_두_번_넣으면_uk_users_login_id_위반이다() {
    // given
    mtsJdbc.update(INSERT_USER, "inv01", "INVESTOR", "ACTIVE", null);

    // when
    Throwable thrown =
        catchThrowable(() -> mtsJdbc.update(INSERT_USER, "inv01", "INVESTOR", "ACTIVE", null));

    // then
    assertSqlError(thrown, "23505", "uk_users_login_id");
  }

  @ParameterizedTest
  @ValueSource(strings = {"USER", "STAFF", "ADMIN"})
  void role이_INVESTOR가_아니면_ck_users_role_위반이다(String role) {
    // given
    Object[] row = {"inv01", role, "ACTIVE", null};

    // when
    Throwable thrown = catchThrowable(() -> mtsJdbc.update(INSERT_USER, row));

    // then
    assertSqlError(thrown, "23514", "ck_users_role");
  }

  @Test
  void users_status가_허용값이_아니면_ck_users_status_위반이다() {
    // given
    Object[] row = {"inv01", "INVESTOR", "DELETED", null};

    // when
    Throwable thrown = catchThrowable(() -> mtsJdbc.update(INSERT_USER, row));

    // then
    assertSqlError(thrown, "23514", "ck_users_status");
  }

  @Test
  void 한_user에_investor를_두_번_넣으면_uk_investors_user_id_위반이다() {
    // given
    long userId = insertUser("inv01");
    mtsJdbc.update(INSERT_INVESTOR, userId, "C000000001", "홍길동", "ACTIVE");

    // when
    Throwable thrown =
        catchThrowable(
            () -> mtsJdbc.update(INSERT_INVESTOR, userId, "C000000002", "홍길동", "ACTIVE"));

    // then
    assertSqlError(thrown, "23505", "uk_investors_user_id");
  }

  @Test
  void 같은_customer_code를_두_번_넣으면_uk_investors_customer_code_위반이다() {
    // given
    long first = insertUser("inv01");
    long second = insertUser("inv02");
    mtsJdbc.update(INSERT_INVESTOR, first, "C000000001", "홍길동", "ACTIVE");

    // when
    Throwable thrown =
        catchThrowable(
            () -> mtsJdbc.update(INSERT_INVESTOR, second, "C000000001", "김철수", "ACTIVE"));

    // then
    assertSqlError(thrown, "23505", "uk_investors_customer_code");
  }

  @Test
  void 없는_user_id로_investor를_넣으면_fk_investors_user_id_위반이다() {
    // given
    Object[] row = {999L, "C000000001", "홍길동", "ACTIVE"};

    // when
    Throwable thrown = catchThrowable(() -> mtsJdbc.update(INSERT_INVESTOR, row));

    // then
    assertSqlError(thrown, "23503", "fk_investors_user_id");
  }

  @Test
  void investors_status가_허용값이_아니면_ck_investors_status_위반이다() {
    // given
    long userId = insertUser("inv01");

    // when
    Throwable thrown =
        catchThrowable(
            () -> mtsJdbc.update(INSERT_INVESTOR, userId, "C000000001", "홍길동", "DELETED"));

    // then
    assertSqlError(thrown, "23514", "ck_investors_status");
  }

  @ParameterizedTest
  @MethodSource("nullInvestorColumns")
  void investors의_필수_컬럼이_NULL이면_NOT_NULL_위반이다(
      String column, Boolean nullUserId, String customerCode, String name, String status) {
    // given
    Long userId = nullUserId ? null : insertUser("inv01");

    // when
    Throwable thrown =
        catchThrowable(() -> mtsJdbc.update(INSERT_INVESTOR, userId, customerCode, name, status));

    // then
    assertSqlError(thrown, "23502", column);
  }

  static Stream<Arguments> nullInvestorColumns() {
    return Stream.of(
        Arguments.of("user_id", true, "C000000001", "홍길동", "ACTIVE"),
        Arguments.of("customer_code", false, null, "홍길동", "ACTIVE"),
        Arguments.of("name", false, "C000000001", null, "ACTIVE"),
        Arguments.of("status", false, "C000000001", "홍길동", null));
  }

  @ParameterizedTest
  @ValueSource(strings = {"mts.investors", "mts.users"})
  void 앱_계정_mts_user는_users와_investors를_DELETE할_수_없다(String table) {
    // given
    long userId = insertUser("inv01");
    mtsJdbc.update(INSERT_INVESTOR, userId, "C000000001", "홍길동", "ACTIVE");

    // when
    Throwable thrown = catchThrowable(() -> mtsJdbc.update("DELETE FROM " + table));

    // then
    assertSqlError(thrown, "42501", "permission denied");
  }

  @Test
  void 앱_계정_mts_user는_investors를_조회하고_status를_바꿀_수_있다() {
    // given
    long userId = insertUser("inv01");
    mtsJdbc.update(INSERT_INVESTOR, userId, "C000000001", "홍길동", "ACTIVE");

    // when
    int updated =
        mtsJdbc.update("UPDATE mts.investors SET status = 'INACTIVE' WHERE user_id = ?", userId);

    // then
    assertThat(updated).isEqualTo(1);
    assertThat(
            mtsJdbc.queryForObject(
                "SELECT status FROM mts.investors WHERE user_id = ?", String.class, userId))
        .isEqualTo("INACTIVE");
  }

  @Test
  void 앱_계정_mts_user는_customer_code_시퀀스에서_다음_번호를_1부터_차례로_받는다() {
    // given
    String nextval = "SELECT nextval('mts.investors_customer_code_seq')";

    // when
    Long first = mtsJdbc.queryForObject(nextval, Long.class);
    Long second = mtsJdbc.queryForObject(nextval, Long.class);

    // then
    assertThat(first).isEqualTo(1L);
    assertThat(second).isEqualTo(2L);
  }

  @Test
  void customer_code_시퀀스는_9자리를_넘는_번호를_만들지_않는다() {
    // given
    ADMIN_JDBC.execute("SELECT setval('mts.investors_customer_code_seq', 999999999)");

    // when
    Throwable thrown =
        catchThrowable(() ->
            mtsJdbc.queryForObject(
                "SELECT nextval('mts.investors_customer_code_seq')", Long.class));

    // then
    assertSqlError(thrown, "2200H", "maximum value");
  }

  @ParameterizedTest
  @MethodSource("otherServiceAccounts")
  void 다른_서비스_계정은_mts_users를_조회할_수_없다(String user, String password) {
    // given
    JdbcTemplate otherJdbc =
        new JdbcTemplate(new DriverManagerDataSource(jdbcUrl(), user, password));

    // when
    Throwable thrown =
        catchThrowable(
            () -> otherJdbc.queryForObject("SELECT count(*) FROM mts.users", Long.class));

    // then
    assertSqlError(thrown, "42501", "permission denied");
  }

  static Stream<Arguments> otherServiceAccounts() {
    return Stream.of(
        Arguments.of(ISSUER_USER, ISSUER_PASSWORD), Arguments.of(BROKER_USER, BROKER_PASSWORD));
  }

  private long insertUser(String loginId) {
    return mtsJdbc.queryForObject(
        "INSERT INTO mts.users (login_id, role, status) VALUES (?, 'INVESTOR', 'ACTIVE') RETURNING id",
        Long.class,
        loginId);
  }

  private static void assertSqlError(Throwable thrown, String sqlState, String messagePart) {
    assertThat(thrown)
        .isInstanceOfSatisfying(
            DataAccessException.class,
            e ->
                assertThat(e.getMostSpecificCause())
                    .isInstanceOfSatisfying(
                        SQLException.class,
                        sql -> {
                          assertThat(sql.getSQLState()).isEqualTo(sqlState);
                          assertThat(sql.getMessage()).contains(messagePart);
                        }));
  }
}
