package com.woncoin.issuer.global.support;

import com.woncoin.common.support.PostgresIntegrationSupport;
import com.woncoin.issuer.global.security.TestTokens;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@SpringBootTest(properties = "jwt.secret=" + TestTokens.SECRET)
@AutoConfigureMockMvc
public abstract class IntegrationTestSupport extends PostgresIntegrationSupport {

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
    ADMIN_JDBC.execute("TRUNCATE issuer.users RESTART IDENTITY CASCADE");
  }
}
