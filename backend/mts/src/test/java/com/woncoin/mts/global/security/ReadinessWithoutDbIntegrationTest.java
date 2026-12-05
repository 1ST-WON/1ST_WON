package com.woncoin.mts.global.security;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.mts.global.support.IntegrationTestSupport;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.health.contributor.Health;
import org.springframework.boot.health.contributor.HealthIndicator;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

// RDS 예비 DB 전환 중처럼 DB 지표만 DOWN일 때를 만든다. 같은 이름의 Bean이 있으면 Boot의 DB 지표는 등록되지 않는다.
@Import(ReadinessWithoutDbIntegrationTest.DbDown.class)
class ReadinessWithoutDbIntegrationTest extends IntegrationTestSupport {

  @Autowired private MockMvc mockMvc;

  @Test
  void DB_지표가_DOWN이어도_readiness는_200이다() throws Exception {
    // given
    var readiness = get("/actuator/health/readiness");

    // when
    var response = mockMvc.perform(readiness);

    // then
    response.andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP"));
  }

  @Test
  void DB_지표가_DOWN이면_전체_health는_503이다() throws Exception {
    // given
    var health = get("/actuator/health");

    // when
    var response = mockMvc.perform(health);

    // then
    response
        .andExpect(status().isServiceUnavailable())
        .andExpect(jsonPath("$.status").value("DOWN"));
  }

  @TestConfiguration
  static class DbDown {
    @Bean
    HealthIndicator dbHealthIndicator() {
      return () -> Health.down().build();
    }
  }
}
