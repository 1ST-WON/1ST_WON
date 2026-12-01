package com.woncoin.issuer.global.security;

import com.nimbusds.jwt.JWTClaimsSet;
import com.woncoin.common.security.JwtTestTokens;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;

public final class TestTokens extends JwtTestTokens {

  private TestTokens() {}

  public static JWTClaimsSet.Builder validClaims() {
    return claims("issuer", "USER");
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

  public static String valid() {
    return hs256(validClaims().build(), SECRET);
  }
}
