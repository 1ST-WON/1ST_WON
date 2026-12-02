package com.woncoin.common.security;

import java.util.List;
import java.util.Set;
import org.springframework.security.web.util.matcher.RequestMatcher;

// 서비스마다 다른 값(aud, 허용 role, 공개 API, 인증이 필요한 경로)은 각 서비스가 이 Bean 하나로 넘긴다.
public record SecurityPolicy(
    String audience,
    Set<String> allowedRoles,
    List<RequestMatcher> publicEndpoints,
    String authenticatedPattern,
    List<RequestMatcher> additionalAuthenticatedEndpoints) {

  public SecurityPolicy {
    allowedRoles = Set.copyOf(allowedRoles);
    publicEndpoints = List.copyOf(publicEndpoints);
    additionalAuthenticatedEndpoints = List.copyOf(additionalAuthenticatedEndpoints);
  }

  public SecurityPolicy(
      String audience,
      Set<String> allowedRoles,
      List<RequestMatcher> publicEndpoints,
      String authenticatedPattern) {
    this(audience, allowedRoles, publicEndpoints, authenticatedPattern, List.of());
  }
}
