package com.woncoin.broker.global.support;

import com.woncoin.broker.global.security.TestTokens;
import com.woncoin.common.support.PostgresIntegrationSupport;
import java.nio.file.Path;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@SpringBootTest(properties = "jwt.secret=" + TestTokens.SECRET)
@AutoConfigureMockMvc
public abstract class IntegrationTestSupport extends PostgresIntegrationSupport {

  // 테스트마다 users를 비우므로 시드가 마이그레이션에 섞였는지는 적용 직후에 세어 둔 값으로만 알 수 있다.
  protected static final long BROKER_USERS_AFTER_MIGRATE =
      ADMIN_JDBC.queryForObject("SELECT count(*) FROM broker.users", Long.class);

  @DynamicPropertySource
  static void datasource(DynamicPropertyRegistry registry) {
    registry.add("spring.datasource.url", () -> jdbcUrl() + "?currentSchema=broker");
    registry.add("spring.datasource.username", () -> BROKER_USER);
    registry.add("spring.datasource.password", () -> BROKER_PASSWORD);
    // 여러 테스트 컨텍스트가 PostgreSQL 컨테이너 하나를 공유해 연결 한도를 넘길 수 있다.
    registry.add("spring.datasource.hikari.maximum-pool-size", () -> 5);
    registry.add(
        "spring.datasource.hikari.connection-init-sql",
        () -> "SET lock_timeout = '5s'; SET statement_timeout = '5s'");
  }

  // broker_user에는 DELETE 권한이 없어서 정리는 컨테이너 관리자 계정으로 한다.
  @BeforeEach
  void truncateUsers() {
    ADMIN_JDBC.execute("TRUNCATE broker.users RESTART IDENTITY CASCADE");
  }

  protected static Path localSeedDir() {
    return INFRA_DIR.resolve("seed/local");
  }
}
