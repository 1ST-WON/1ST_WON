package com.woncoin.issuer.global.security;

import com.woncoin.common.security.JwtConfig;
import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.common.security.SecurityConfig;
import com.woncoin.common.security.SecurityErrorHandler;
import java.time.Clock;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;

@TestConfiguration
@Import({
  SecurityConfig.class,
  JwtConfig.class,
  JwtTokenProvider.class,
  SecurityErrorHandler.class,
  IssuerSecurityPolicyConfig.class
})
public class SecurityTestConfig {

  @Bean
  Clock clock() {
    return TestTokens.FIXED_CLOCK;
  }
}
