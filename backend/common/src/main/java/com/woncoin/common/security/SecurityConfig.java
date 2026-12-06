package com.woncoin.common.security;

import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.server.resource.web.BearerTokenResolver;
import org.springframework.security.oauth2.server.resource.web.DefaultBearerTokenResolver;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;

@Configuration
@EnableWebSecurity
@RequiredArgsConstructor
public class SecurityConfig {

  // ALB 헬스 체크는 토큰 없이 온다. 다른 actuator 경로는 노출 설정과 별개로 아래 denyAll에 걸린다.
  private static final RequestMatcher HEALTH =
      PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.GET, "/actuator/health/**");

  private final SecurityErrorHandler securityErrorHandler;
  private final SecurityPolicy securityPolicy;

  @Bean
  public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
    List<RequestMatcher> permitted = new ArrayList<>(securityPolicy.publicEndpoints());
    permitted.add(HEALTH);
    RequestMatcher publicEndpoints = new OrRequestMatcher(permitted);
    http.csrf(AbstractHttpConfigurer::disable)
        .formLogin(AbstractHttpConfigurer::disable)
        .httpBasic(AbstractHttpConfigurer::disable)
        .logout(AbstractHttpConfigurer::disable)
        .sessionManagement(
            session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(authorize ->
            authorize
                .requestMatchers(publicEndpoints)
                .permitAll()
                .requestMatchers("/error")
                .permitAll()
                .requestMatchers(securityPolicy.authenticatedPattern())
                .authenticated()
                .requestMatchers(
                    securityPolicy
                        .additionalAuthenticatedEndpoints()
                        .toArray(RequestMatcher[]::new))
                .authenticated()
                .anyRequest()
                .denyAll())
        .oauth2ResourceServer(resourceServer ->
            resourceServer
                .bearerTokenResolver(bearerTokenResolver(publicEndpoints))
                .authenticationEntryPoint(securityErrorHandler)
                .accessDeniedHandler(securityErrorHandler)
                .jwt(Customizer.withDefaults()))
        .exceptionHandling(exceptions ->
            exceptions
                .authenticationEntryPoint(securityErrorHandler)
                .accessDeniedHandler(securityErrorHandler));
    return http.build();
  }

  @Bean
  public PasswordEncoder passwordEncoder() {
    return new BCryptPasswordEncoder();
  }

  // 공개 API(로그인 등)는 만료·위조 토큰이 붙어 와도 토큰 검증 없이 처리해야 한다.
  private static BearerTokenResolver bearerTokenResolver(RequestMatcher publicEndpoints) {
    DefaultBearerTokenResolver delegate = new DefaultBearerTokenResolver();
    return request -> publicEndpoints.matches(request) ? null : delegate.resolve(request);
  }
}
