package com.woncoin.broker.global.security;

import com.woncoin.common.security.SecurityErrorHandler;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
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

@Configuration
public class IssuerInternalSecurityConfig {
  @Bean
  @Order(2)
  SecurityFilterChain issuerInternalChain(
      HttpSecurity http,
      SecurityErrorHandler errors,
      @Value("${ISSUER_BROKER_SERVICE_TOKEN:}") String token,
      @Value("${MTS_BROKER_SERVICE_TOKEN:}") String mtsToken,
      @Value("${BROKER_ISSUER_SERVICE_TOKEN:}") String outboundToken)
      throws Exception {
    byte[] expected = token.getBytes(StandardCharsets.UTF_8);
    boolean configured = token.length() >= 32 && !token.equals(mtsToken);
    var receive =
        PathPatternRequestMatcher.withDefaults()
            .matcher(HttpMethod.POST, "/api/v1/internal/issuer/events");
    return http.securityMatcher("/api/v1/internal/issuer/**")
        .csrf(AbstractHttpConfigurer::disable)
        .sessionManagement(
            session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(auth ->
            auth.anyRequest()
                .access((authentication, context) -> {
                  var request = context.getRequest();
                  String header = request.getHeader("Authorization");
                  return new AuthorizationDecision(
                      configured
                          && (HttpMethod.GET.matches(request.getMethod())
                              || (receive.matches(request)
                                  && token.matches("[!-~]{32,}")
                                  && !token.equals(outboundToken)))
                          && header != null
                          && header.startsWith("Bearer ")
                          && MessageDigest.isEqual(
                              expected, header.substring(7).getBytes(StandardCharsets.UTF_8)));
                }))
        .exceptionHandling(
            handler -> handler.authenticationEntryPoint(errors).accessDeniedHandler(errors))
        .build();
  }
}
