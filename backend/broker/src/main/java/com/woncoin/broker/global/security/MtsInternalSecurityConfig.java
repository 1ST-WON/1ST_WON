package com.woncoin.broker.global.security;

import com.woncoin.common.security.SecurityErrorHandler;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class MtsInternalSecurityConfig {
  @Bean
  @Order(1)
  SecurityFilterChain mtsInternalChain(
      HttpSecurity http,
      SecurityErrorHandler errors,
      @Value("${MTS_BROKER_SERVICE_TOKEN:}") String token)
      throws Exception {
    byte[] expected = token.getBytes(StandardCharsets.UTF_8);
    return http.securityMatcher("/api/v1/internal/mts/**")
        .csrf(AbstractHttpConfigurer::disable)
        .sessionManagement(
            session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(auth ->
            auth.anyRequest()
                .access((authentication, context) -> {
                  String header = context.getRequest().getHeader("Authorization");
                  return new AuthorizationDecision(
                      token.length() >= 32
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
