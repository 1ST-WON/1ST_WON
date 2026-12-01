package com.woncoin.broker.global.security;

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

public final class TestTokens {

  public static final String SECRET = "test-only-jwt-secret-0123456789-abcdef";
  public static final String OTHER_SECRET = "another-test-jwt-secret-0123456789-xyz";
  public static final Instant NOW = Instant.parse("2026-11-30T00:00:00Z");
  public static final Clock FIXED_CLOCK = Clock.fixed(NOW, ZoneOffset.UTC);

  private TestTokens() {}

  public static JWTClaimsSet.Builder validClaims() {
    return new JWTClaimsSet.Builder()
        .subject("1")
        .audience("broker")
        .claim("role", "STAFF")
        .issueTime(Date.from(NOW))
        .expirationTime(Date.from(NOW.plus(Duration.ofHours(1))));
  }

  public static String expiredBy(Duration ago) {
    Instant expiresAt = NOW.minus(ago);
    return hs256(
        validClaims()
            .issueTime(Date.from(expiresAt.minus(Duration.ofHours(1))))
            .expirationTime(Date.from(expiresAt))
            .build(),
        SECRET);
  }

  // 같은 JWT_SECRET을 쓰는 issuer가 실제로 발급하는 모양이다. broker에서는 aud와 role이 모두 틀려야 한다.
  public static String issuerIssued() {
    return hs256(validClaims().audience("issuer").claim("role", "USER").build(), SECRET);
  }

  public static String valid() {
    return hs256(validClaims().build(), SECRET);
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
