package com.woncoin.issuer.global.security;

import com.nimbusds.jose.JOSEObject;
import java.text.ParseException;
import java.util.regex.Pattern;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2ErrorCodes;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimNames;

// Nimbus가 파싱하면서 숫자·불리언 sub를 문자열로 바꾸므로 원래 타입은 서명 검증이 끝난 페이로드 원문에서 확인한다.
public class JwtSubjectValidator implements OAuth2TokenValidator<Jwt> {

  private static final Pattern POSITIVE_INTEGER = Pattern.compile("[1-9][0-9]*");

  private static final OAuth2Error INVALID_SUBJECT =
      new OAuth2Error(
          OAuth2ErrorCodes.INVALID_TOKEN, "sub must be a positive integer string", null);

  @Override
  public OAuth2TokenValidatorResult validate(Jwt jwt) {
    return isValid(rawSubject(jwt))
        ? OAuth2TokenValidatorResult.success()
        : OAuth2TokenValidatorResult.failure(INVALID_SUBJECT);
  }

  private static Object rawSubject(Jwt jwt) {
    try {
      return JOSEObject.parse(jwt.getTokenValue())
          .getPayload()
          .toJSONObject()
          .get(JwtClaimNames.SUB);
    } catch (ParseException e) {
      return null;
    }
  }

  private static boolean isValid(Object subject) {
    if (!(subject instanceof String value) || !POSITIVE_INTEGER.matcher(value).matches()) {
      return false;
    }
    try {
      return Long.parseLong(value) > 0;
    } catch (NumberFormatException e) {
      return false;
    }
  }
}
