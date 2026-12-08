package com.woncoin.mts.global.security;

import com.woncoin.common.security.SecurityPolicy;
import com.woncoin.mts.auth.entity.UserRole;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;

@Configuration
public class MtsSecurityPolicyConfig {

  @Bean
  public SecurityPolicy securityPolicy() {
    return new SecurityPolicy(
        "mts",
        Arrays.stream(UserRole.values()).map(Enum::name).collect(Collectors.toSet()),
        List.of(
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/mts/auth/login"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/mts/auth/register"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/mts/auth/passkeys/authentication/options"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/mts/auth/passkeys/authentication/verify")),
        "/api/v1/mts/**",
        List.of(
            PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.GET, "/api/v1/auth/me"),
            PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.GET, "/api/v1/accounts"),
            PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.GET, "/api/v1/offerings"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/offerings/{id}"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/offerings/{id}/disclosure"),
            PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.POST, "/api/v1/accounts"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/accounts/{id}/pin-registrations"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/accounts/{id}/pin-verifications"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/offerings/{id}/disclosure-acknowledgments"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/order-validations"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/offerings/{id}/subscriptions"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/subscriptions"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/subscriptions/{id}"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/rights-extinguishments"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/accounts/{id}/cash-balances"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/distributions"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/distributions/{id}"),
            PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.GET, "/api/v1/positions"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/positions/{securityId}"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/tradable-securities"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/tradable-securities/{id}"),
            PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.POST, "/api/v1/orders"),
            PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.GET, "/api/v1/orders"),
            PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.GET, "/api/v1/orders/{id}"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/orders/{id}/cancellations"),
            PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.GET, "/api/v1/executions"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/executions/{tradeId}")));
  }
}
