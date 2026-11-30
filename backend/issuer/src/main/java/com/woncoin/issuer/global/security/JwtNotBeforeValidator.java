package com.woncoin.issuer.global.security;

import java.time.Clock;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2ErrorCodes;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;

@RequiredArgsConstructor
public class JwtNotBeforeValidator implements OAuth2TokenValidator<Jwt> {

  private final Clock clock;

  @Override
  public OAuth2TokenValidatorResult validate(Jwt jwt) {
    Instant notBefore = jwt.getNotBefore();
    if (notBefore != null && clock.instant().isBefore(notBefore)) {
      return OAuth2TokenValidatorResult.failure(
          new OAuth2Error(OAuth2ErrorCodes.INVALID_TOKEN, "token not yet valid", null));
    }
    return OAuth2TokenValidatorResult.success();
  }
}
