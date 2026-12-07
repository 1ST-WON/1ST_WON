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
                .matcher(HttpMethod.POST, "/api/v1/issuer/auth/register"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/issuer/auth/refresh")),
        "/api/v1/issuer/**",
        List.of(
            PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.GET, "/api/v1/companies"),
            PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.POST, "/api/v1/companies"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/companies/{companyId}/documents"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/companies/{companyId}/documents"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/companies/{companyId}/registration"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/companies/{companyId}/registration-requests"),
            PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.POST, "/api/v1/projects"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/projects/{id}/documents"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/projects/{id}/documents"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/projects/{id}/review-requests"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/projects/{id}/review-supplements"),
            PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.GET, "/api/v1/projects"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/projects/{id}"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/projects/*/reviews"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/projects/*/valuations"),
            PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.GET, "/api/v1/offerings/*"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/securities/*/distributions"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/offerings/*/allocation-results"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/securities/*/issuance-results"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/securities/*/funding-settlements"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/securities/*/overview"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/securities/*/rights-summary"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/securities/*/rights-events"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/securities/*/trading-summary"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/securities/*/closeout"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/projects/{id}/issuance-applications"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/projects/*/contracts"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/contracts/{id}/acceptances"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/contracts/{id}/rejections"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/offerings/*/subscription-trends"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/projects/{id}/performance-reports"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.GET, "/api/v1/projects/*/performance-reports"),
            PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/distributions/{id}/payout-requests")));
  }
}
