package com.woncoin.issuer.global.security;

import com.woncoin.common.security.SecurityPolicy;
import com.woncoin.issuer.auth.entity.UserRole;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;

@Configuration
public class IssuerSecurityPolicyConfig {

  @Bean
  public SecurityPolicy securityPolicy() {
    return new SecurityPolicy(
        "issuer",
        Arrays.stream(UserRole.values()).map(Enum::name).collect(Collectors.toSet()),
        List.of(
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/issuer/auth/login"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/issuer/auth/register")),
        "/api/v1/issuer/**",
        List.of(
            PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.POST, "/api/v1/companies"),
            PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.POST, "/api/v1/projects"),
            PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.GET, "/api/v1/projects"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/projects/{id}")));
  }
}
