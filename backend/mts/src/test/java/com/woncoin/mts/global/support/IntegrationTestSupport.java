package com.woncoin.mts.global.support;

import com.woncoin.common.support.PostgresIntegrationSupport;
import com.woncoin.mts.global.security.TestTokens;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@SpringBootTest(properties = "jwt.secret=" + TestTokens.SECRET)
@AutoConfigureMockMvc
public abstract class IntegrationTestSupport extends PostgresIntegrationSupport {

  // 테스트마다 테이블을 비우므로 시드가 마이그레이션에 섞였는지는 적용 직후에 세어 둔 값으로만 알 수 있다.
  protected static final long MTS_USERS_AFTER_MIGRATE =
      ADMIN_JDBC.queryForObject("SELECT count(*) FROM mts.users", Long.class);
  protected static final long MTS_INVESTORS_AFTER_MIGRATE =
      ADMIN_JDBC.queryForObject("SELECT count(*) FROM mts.investors", Long.class);

  @DynamicPropertySource
  static void datasource(DynamicPropertyRegistry registry) {
    registry.add("spring.datasource.url", () -> jdbcUrl() + "?currentSchema=mts");
    registry.add("spring.datasource.username", () -> MTS_USER);
    registry.add("spring.datasource.password", () -> MTS_PASSWORD);
    registry.add(
        "spring.datasource.hikari.connection-init-sql",
        () -> "SET lock_timeout = '5s'; SET statement_timeout = '5s'");
  }

  // mts_user에는 DELETE 권한이 없어서 정리는 컨테이너 관리자 계정으로 한다.
  // customer_code 시퀀스는 investors 컬럼 소유라 RESTART IDENTITY가 함께 1로 되돌린다.
  @BeforeEach
  void truncateTables() {
    ADMIN_JDBC.execute(
        """
        TRUNCATE mts.passkey_challenges, mts.user_credentials, mts.user_entities,
                 mts.sessions, mts.investors, mts.users RESTART IDENTITY
        """);
  }
}
