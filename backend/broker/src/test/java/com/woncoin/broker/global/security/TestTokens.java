package com.woncoin.broker.global.security;

import com.nimbusds.jwt.JWTClaimsSet;
import com.woncoin.common.security.JwtTestTokens;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;

public final class TestTokens extends JwtTestTokens {

  private TestTokens() {}

  public static JWTClaimsSet.Builder validClaims() {
    return claims("broker", "STAFF");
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
}
