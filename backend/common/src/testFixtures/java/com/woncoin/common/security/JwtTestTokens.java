package com.woncoin.common.security;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.PlainJWT;
import com.nimbusds.jwt.SignedJWT;
import java.nio.charset.StandardCharsets;
import java.security.KeyPairGenerator;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Date;

// aud·role처럼 서비스마다 다른 값은 각 서비스의 TestTokens가 이 클래스를 상속해 채운다.
public class JwtTestTokens {

  public static final String SECRET = "test-only-jwt-secret-0123456789-abcdef";
  public static final String OTHER_SECRET = "another-test-jwt-secret-0123456789-xyz";
  public static final Instant NOW = Instant.parse("2026-11-30T00:00:00Z");
  public static final Clock FIXED_CLOCK = Clock.fixed(NOW, ZoneOffset.UTC);

  protected JwtTestTokens() {}

  public static JWTClaimsSet.Builder claims(String audience, String role) {
    return new JWTClaimsSet.Builder()
        .subject("1")
        .audience(audience)
        .claim("role", role)
        .issueTime(Date.from(NOW))
        .expirationTime(Date.from(NOW.plus(Duration.ofHours(1))));
  }

  public static String hs256(JWTClaimsSet claims, String secret) {
    try {
      SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256), claims);
      jwt.sign(new MACSigner(secret.getBytes(StandardCharsets.UTF_8)));
      return jwt.serialize();
    } catch (JOSEException e) {
      throw new IllegalStateException(e);
    }
  }

  public static String rs256(JWTClaimsSet claims) {
    try {
      KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
      generator.initialize(2048);
      SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.RS256), claims);
      jwt.sign(new RSASSASigner(generator.generateKeyPair().getPrivate()));
      return jwt.serialize();
    } catch (JOSEException | NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }

  public static String unsigned(JWTClaimsSet claims) {
    return new PlainJWT(claims).serialize();
  }
}
