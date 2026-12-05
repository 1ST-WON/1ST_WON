package com.woncoin.issuer.global.support;

import java.time.Clock;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

// 모든 통합 테스트 컨텍스트가 같은 시계 빈을 써야 컨텍스트가 늘지 않는다.
@TestConfiguration(proxyBeanMethods = false)
public class TestClockConfig {

  @Bean
  @Primary
  public Clock testClock() {
    return TestClock.INSTANCE;
  }
}
