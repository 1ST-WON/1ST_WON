package com.woncoin.issuer.global.security;

import com.woncoin.common.security.SecurityErrorHandler;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;

// Broker가 보내는 편지만 받는 경로다. 사용자 JWT 체인보다 먼저 걸러 서비스 토큰으로만 통과시킨다.
// 토큰이 없거나 쓸 수 없으면 앱은 뜨되 이 경로는 모두 401이다. 401·403은 다시 보내도 같아 보내는 쪽 전달기가 바로 FAILED로
// 보관하므로(Issuer 전달기와 같은 정책), 토큰을 고친 뒤 FAILED 편지를 PENDING으로 되돌려 다시 보내야 한다.
@Slf4j
@Configuration
public class BrokerEventSecurityConfig {

  @Bean
  @Order(1)
  SecurityFilterChain brokerEventChain(
      HttpSecurity http,
      SecurityErrorHandler errors,
      @Value("${issuer.internal.broker-event-token:}") String token,
      @Value("${broker.service-token:}") String outboundToken)
      throws Exception {
    boolean configured = BrokerEventToken.usable(token, outboundToken);
    if (!configured) {
      log.warn("BROKER_ISSUER_SERVICE_TOKEN이 없거나 쓸 수 없어 Broker 편지 수신을 모두 거절한다.");
    }
    byte[] expected = ("Bearer " + token).getBytes(StandardCharsets.UTF_8);
    var paths = PathPatternRequestMatcher.withDefaults();
    var companyList =
        paths.matcher(HttpMethod.GET, "/api/v1/internal/broker/company-registrations");
    var companyDetail =
        paths.matcher(HttpMethod.GET, "/api/v1/internal/broker/company-registrations/{id}");
    var projectList = paths.matcher(HttpMethod.GET, "/api/v1/internal/broker/projects");
    var projectDetail = paths.matcher(HttpMethod.GET, "/api/v1/internal/broker/projects/{id}");
    var companyFile =
        paths.matcher(
            HttpMethod.GET,
            "/api/v1/internal/broker/companies/{companyId}/documents/{documentId}/file");
    var projectFile =
        paths.matcher(
            HttpMethod.GET,
            "/api/v1/internal/broker/projects/{projectId}/documents/{documentId}/file");
    return http.securityMatcher("/api/v1/internal/broker/**")
        .csrf(AbstractHttpConfigurer::disable)
        .formLogin(AbstractHttpConfigurer::disable)
        .httpBasic(AbstractHttpConfigurer::disable)
        .logout(AbstractHttpConfigurer::disable)
        .sessionManagement(
            session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(auth ->
            auth.anyRequest()
                .access((authentication, context) -> {
                  var request = context.getRequest();
                  String header = request.getHeader("Authorization");
                  return new AuthorizationDecision(
                      configured
                          && (HttpMethod.POST.matches(request.getMethod())
                              || companyList.matches(request)
                              || companyDetail.matches(request)
                              || projectList.matches(request)
                              || projectDetail.matches(request)
                              || companyFile.matches(request)
                              || projectFile.matches(request))
                          && header != null
                          && MessageDigest.isEqual(
                              expected, header.getBytes(StandardCharsets.UTF_8)));
                }))
        .exceptionHandling(
            handler -> handler.authenticationEntryPoint(errors).accessDeniedHandler(errors))
        .build();
  }
}
