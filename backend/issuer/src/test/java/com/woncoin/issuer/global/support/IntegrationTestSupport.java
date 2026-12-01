package com.woncoin.issuer.global.support;

import com.woncoin.issuer.global.security.TestTokens;
import java.io.IOException;
import java.io.Reader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Properties;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

@SpringBootTest(properties = "jwt.secret=" + TestTokens.SECRET)
@AutoConfigureMockMvc
public abstract class IntegrationTestSupport {

  private static final String DB_NAME = "woncoin";
  private static final String ISSUER_USER = "issuer_user";
  private static final String ISSUER_PASSWORD = "test-only-issuer-password";
  private static final String BROKER_USER = "broker_user";
  private static final String MTS_USER = "mts_user";
  private static final String MIGRATION_USER = "migration_user";
  private static final String MIGRATION_PASSWORD = "test-only-migration-password";

  private static final Path INFRA_DIR = infraDir();

  // 운영과 같은 초기화 스크립트로 역할·스키마·권한을 만들어야 앱 계정(issuer_user)의 GRANT 누락을 잡을 수 있다.
  private static final PostgreSQLContainer POSTGRES =
      new PostgreSQLContainer(DockerImageName.parse("postgres:18.7"))
          .withDatabaseName(DB_NAME)
          .withEnv("TZ", "UTC")
          .withEnv("ISSUER_DB_USER", ISSUER_USER)
          .withEnv("ISSUER_DB_PASSWORD", ISSUER_PASSWORD)
          .withEnv("BROKER_DB_USER", BROKER_USER)
          .withEnv("BROKER_DB_PASSWORD", "test-only-broker-password")
          .withEnv("MTS_DB_USER", MTS_USER)
          .withEnv("MTS_DB_PASSWORD", "test-only-mts-password")
          .withEnv("MIGRATION_DB_USER", MIGRATION_USER)
          .withEnv("MIGRATION_DB_PASSWORD", MIGRATION_PASSWORD)
          .withCopyFileToContainer(
              MountableFile.forHostPath(INFRA_DIR.resolve("postgres/init/01-init-db.sql")),
              "/docker-entrypoint-initdb.d/01-init-db.sql");

  protected static final Flyway FLYWAY;
  protected static final JdbcTemplate ADMIN_JDBC;

  // 컨테이너는 JVM에서 한 번만 띄워 모든 통합 테스트가 같이 쓴다. 종료는 Testcontainers가 맡는다.
  static {
    POSTGRES.start();
    FLYWAY = Flyway.configure().configuration(flywayProperties()).load();
    FLYWAY.migrate();
    ADMIN_JDBC =
        new JdbcTemplate(
            new DriverManagerDataSource(
                POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword()));
  }

  @DynamicPropertySource
  static void datasource(DynamicPropertyRegistry registry) {
    registry.add("spring.datasource.url", () -> jdbcUrl() + "?currentSchema=issuer");
    registry.add("spring.datasource.username", () -> ISSUER_USER);
    registry.add("spring.datasource.password", () -> ISSUER_PASSWORD);
    registry.add(
        "spring.datasource.hikari.connection-init-sql",
        () -> "SET lock_timeout = '5s'; SET statement_timeout = '5s'");
  }

  // issuer_user에는 DELETE 권한이 없어서 정리는 컨테이너 관리자 계정으로 한다.
  @BeforeEach
  void truncateUsers() {
    ADMIN_JDBC.execute("TRUNCATE issuer.users RESTART IDENTITY");
  }

  protected static Path migrationSqlDir() {
    return INFRA_DIR.resolve("flyway/sql");
  }

  private static Path infraDir() {
    String path = System.getProperty("woncoin.infra.dir");
    if (path == null || path.isBlank()) {
      throw new IllegalStateException("통합 테스트는 Gradle로 실행하세요: pnpm be:test (woncoin.infra.dir 없음)");
    }
    return Path.of(path);
  }

  private static String jdbcUrl() {
    return "jdbc:postgresql://"
        + POSTGRES.getHost()
        + ":"
        + POSTGRES.getMappedPort(PostgreSQLContainer.POSTGRESQL_PORT)
        + "/"
        + DB_NAME;
  }

  // 운영 flyway.conf를 그대로 읽어 스키마·이력 테이블·검증 옵션이 운영과 어긋나지 않게 하고, 접속 정보와 경로만 바꾼다.
  private static Properties flywayProperties() {
    Properties properties = new Properties();
    try (Reader reader =
        Files.newBufferedReader(
            INFRA_DIR.resolve("flyway/conf/flyway.conf"), StandardCharsets.UTF_8)) {
      properties.load(reader);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
    properties.setProperty("flyway.locations", "filesystem:" + migrationSqlDir());
    properties.setProperty("flyway.url", jdbcUrl());
    properties.setProperty("flyway.user", MIGRATION_USER);
    properties.setProperty("flyway.password", MIGRATION_PASSWORD);
    properties.setProperty("flyway.placeholders.issuer_db_user", ISSUER_USER);
    properties.setProperty("flyway.placeholders.broker_db_user", BROKER_USER);
    properties.setProperty("flyway.placeholders.mts_db_user", MTS_USER);
    return properties;
  }
}
