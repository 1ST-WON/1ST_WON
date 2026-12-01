package com.woncoin.mts.global.security;

import com.nimbusds.jwt.JWTClaimsSet;
import com.woncoin.common.security.JwtTestTokens;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;

public final class TestTokens extends JwtTestTokens {

  private TestTokens() {}

  public static JWTClaimsSet.Builder validClaims() {
    return claims("mts", "INVESTOR");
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

  // 같은 JWT_SECRET을 쓰는 issuer·broker가 실제로 발급하는 모양이다. mts에서는 aud와 role이 모두 틀려야 한다.
  public static String issuerIssued() {
    return hs256(claims("issuer", "USER").build(), SECRET);
  }

  public static String brokerIssued() {
    return hs256(claims("broker", "STAFF").build(), SECRET);
  }

  public static String valid() {
    return hs256(validClaims().build(), SECRET);
  }
}
