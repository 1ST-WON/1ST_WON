package com.woncoin.broker.auth.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;

import com.woncoin.broker.global.support.IntegrationTestSupport;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.stream.Stream;
import org.flywaydb.core.api.MigrationInfo;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;

class UsersTableMigrationTest extends IntegrationTestSupport {

  private static final String INSERT_USER =
      "INSERT INTO broker.users (login_id, role, status, password_hash) VALUES (?, ?, ?, ?)";

  @Autowired private JdbcTemplate brokerJdbc;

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
  void 같은_login_id를_두_번_넣으면_uk_users_login_id_위반이다() {
    // given
    brokerJdbc.update(INSERT_USER, "staff01", "STAFF", "ACTIVE", null);

    // when
    Throwable thrown =
        catchThrowable(() -> brokerJdbc.update(INSERT_USER, "staff01", "STAFF", "ACTIVE", null));

    // then
    assertSqlError(thrown, "23505", "uk_users_login_id");
  }

  @Test
  void role이_issuer의_USER면_ck_users_role_위반이다() {
    // given
    Object[] row = {"staff01", "USER", "ACTIVE", null};

    // when
    Throwable thrown = catchThrowable(() -> brokerJdbc.update(INSERT_USER, row));

    // then
    assertSqlError(thrown, "23514", "ck_users_role");
  }

  @Test
  void status가_허용값이_아니면_ck_users_status_위반이다() {
    // given
    Object[] row = {"staff01", "STAFF", "DELETED", null};

    // when
    Throwable thrown = catchThrowable(() -> brokerJdbc.update(INSERT_USER, row));

    // then
    assertSqlError(thrown, "23514", "ck_users_status");
  }

  @Test
  void 앱_계정_broker_user는_users를_DELETE할_수_없다() {
    // given
    brokerJdbc.update(INSERT_USER, "staff01", "STAFF", "ACTIVE", null);

    // when
    Throwable thrown = catchThrowable(() -> brokerJdbc.update("DELETE FROM broker.users"));

    // then
    assertSqlError(thrown, "42501", "permission denied");
  }

  @Test
  void 마이그레이션만_적용하면_broker_users는_비어_있다() {
    // given
    long expected = 0;

    // when
    long rowsAfterMigrate = BROKER_USERS_AFTER_MIGRATE;

    // then
    assertThat(rowsAfterMigrate).isEqualTo(expected);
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
