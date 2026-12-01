package com.woncoin.broker.global.security;

import java.time.Clock;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2ErrorCodes;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;

// 기본 JwtTimestampValidator는 만료도 invalid_token으로 내보내 다른 오류와 구분할 수 없고 허용 오차가 60초다.
@RequiredArgsConstructor
public class JwtExpiryValidator implements OAuth2TokenValidator<Jwt> {

  public static final String EXPIRED_ERROR_CODE = "token_expired";

  private final Clock clock;

  @Override
  public OAuth2TokenValidatorResult validate(Jwt jwt) {
    Instant expiresAt = jwt.getExpiresAt();
    if (expiresAt == null) {
      return OAuth2TokenValidatorResult.failure(
          new OAuth2Error(OAuth2ErrorCodes.INVALID_TOKEN, "exp claim is required", null));
    }
    if (!clock.instant().isBefore(expiresAt)) {
      return OAuth2TokenValidatorResult.failure(
          new OAuth2Error(EXPIRED_ERROR_CODE, "token expired", null));
    }
    return OAuth2TokenValidatorResult.success();
  }
}
