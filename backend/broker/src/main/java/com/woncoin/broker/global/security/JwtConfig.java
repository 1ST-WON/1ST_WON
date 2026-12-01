package com.woncoin.broker.global.security;

import com.woncoin.broker.auth.entity.UserRole;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.Arrays;
import java.util.List;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtClaimNames;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

@Configuration
public class JwtConfig {

  public static final String AUDIENCE = "broker";
  public static final String ROLE_CLAIM = "role";

  // HS256 키는 해시 출력 길이(32바이트)보다 짧으면 안전하지 않다.
  private static final int MIN_SECRET_BYTES = 32;

  public static SecretKey createSecretKey(String secret) {
    byte[] bytes = secret == null ? new byte[0] : secret.getBytes(StandardCharsets.UTF_8);
    if (bytes.length < MIN_SECRET_BYTES) {
      throw new IllegalStateException("JWT_SECRET은 32바이트 이상이어야 합니다.");
    }
    return new SecretKeySpec(bytes, "HmacSHA256");
  }

  @Bean
  public SecretKey jwtSecretKey(@Value("${jwt.secret}") String secret) {
    return createSecretKey(secret);
  }

  @Bean
  public JwtEncoder jwtEncoder(SecretKey jwtSecretKey) {
    return NimbusJwtEncoder.withSecretKey(jwtSecretKey).build();
  }

  @Bean
  public JwtDecoder jwtDecoder(SecretKey jwtSecretKey, Clock clock) {
    NimbusJwtDecoder decoder =
        NimbusJwtDecoder.withSecretKey(jwtSecretKey).macAlgorithm(MacAlgorithm.HS256).build();
    decoder.setJwtValidator(
        new DelegatingOAuth2TokenValidator<>(
            new JwtExpiryValidator(clock),
            new JwtNotBeforeValidator(clock),
            new JwtClaimValidator<List<String>>(
                JwtClaimNames.AUD, aud -> aud != null && aud.contains(AUDIENCE)),
            new JwtSubjectValidator(),
            new JwtClaimValidator<Object>(ROLE_CLAIM, JwtConfig::isValidRole)));
    return decoder;
  }

  private static boolean isValidRole(Object role) {
    return role instanceof String value
        && Arrays.stream(UserRole.values()).anyMatch(userRole -> userRole.name().equals(value));
  }
}
