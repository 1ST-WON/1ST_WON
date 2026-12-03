package com.woncoin.issuer.global.idempotency;

import com.woncoin.common.idempotency.IdempotencyService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.ObjectMapper;

@Configuration
public class IssuerIdempotencyConfig {

  @Bean
  public IdempotencyService idempotencyService(JdbcClient jdbcClient, ObjectMapper objectMapper) {
    return new IdempotencyService("issuer", jdbcClient, objectMapper);
  }
}
