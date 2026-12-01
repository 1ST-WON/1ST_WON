package com.woncoin.broker.global.security;

import com.woncoin.broker.auth.entity.UserRole;
import com.woncoin.common.security.SecurityPolicy;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;

@Configuration
public class BrokerSecurityPolicyConfig {

  @Bean
  public SecurityPolicy securityPolicy() {
    return new SecurityPolicy(
        "broker",
        Arrays.stream(UserRole.values()).map(Enum::name).collect(Collectors.toSet()),
        List.of(
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/broker/auth/login")),
        "/api/v1/broker/**");
  }
}
