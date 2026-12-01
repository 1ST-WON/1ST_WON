package com.woncoin.mts.global.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;

import com.nimbusds.jwt.JWTClaimsSet;
import com.woncoin.common.security.IssuedToken;
import com.woncoin.common.security.JwtConfig;
import com.woncoin.common.security.JwtExpiryValidator;
import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.common.security.SecurityPolicy;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import javax.crypto.SecretKey;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidationException;

class JwtTokenTest {

  private final JwtConfig jwtConfig = new JwtConfig();
  private final SecurityPolicy policy = new MtsSecurityPolicyConfig().securityPolicy();
  private final SecretKey secretKey = JwtConfig.createSecretKey(TestTokens.SECRET);
  private final JwtDecoder decoder =
      jwtConfig.jwtDecoder(secretKey, TestTokens.FIXED_CLOCK, policy);
  private final JwtTokenProvider provider =
      new JwtTokenProvider(jwtConfig.jwtEncoder(secretKey), TestTokens.FIXED_CLOCK, policy);

  @Test
  void 발급한_토큰에는_sub_aud_role_iat_exp가_들어가고_만료는_1시간_뒤다() {
    // given
    Instant expectedExpiresAt = Instant.parse("2026-11-30T01:00:00Z");

    // when
    IssuedToken issued = provider.issue(1L, "INVESTOR");

    // then
    Jwt jwt = decoder.decode(issued.value());
    assertThat(issued.expiresAt()).isEqualTo(expectedExpiresAt);
    assertThat(jwt.getSubject()).isEqualTo("1");
    assertThat(jwt.getAudience()).containsExactly("mts");
    assertThat(jwt.getClaimAsString("role")).isEqualTo("INVESTOR");
    assertThat(jwt.getIssuedAt()).isEqualTo(TestTokens.NOW);
    assertThat(jwt.getExpiresAt()).isEqualTo(expectedExpiresAt);
    assertThat(jwt.getHeaders()).containsEntry("alg", "HS256");
  }

  @Test
  void 서명키가_32바이트보다_짧으면_키를_만들_수_없다() {
    // given
    String shortSecret = "0123456789012345678901234567890";

    // when
    Throwable thrown = catchThrowable(() -> JwtConfig.createSecretKey(shortSecret));

    // then
    assertThat(thrown).isInstanceOf(IllegalStateException.class);
  }

  @Test
  void 만료_1초_뒤의_토큰은_만료_오류로_거절된다() {
    // given
    String token = TestTokens.expiredBy(Duration.ofSeconds(1));

    // when
    Throwable thrown = catchThrowable(() -> decoder.decode(token));

    // then
    assertThat(thrown)
        .isInstanceOfSatisfying(
            JwtValidationException.class,
            e ->
                assertThat(e.getErrors())
                    .extracting(OAuth2Error::getErrorCode)
                    .contains(JwtExpiryValidator.EXPIRED_ERROR_CODE));
  }

  @Test
  void 만료_1초_전의_토큰은_통과한다() {
    // given
    String token =
        TestTokens.hs256(
            TestTokens.validClaims()
                .expirationTime(Date.from(TestTokens.NOW.plus(Duration.ofSeconds(1))))
                .build(),
            TestTokens.SECRET);

    // when
    Jwt jwt = decoder.decode(token);

    // then
    assertThat(jwt.getSubject()).isEqualTo("1");
  }

  @Test
  void 다른_키로_서명한_토큰은_거절된다() {
    // given
    String token = TestTokens.hs256(TestTokens.validClaims().build(), TestTokens.OTHER_SECRET);

    // when
    Throwable thrown = catchThrowable(() -> decoder.decode(token));

    // then
    assertThat(thrown).isInstanceOf(BadJwtException.class);
  }

  @Test
  void 서명이_없는_none_토큰은_거절된다() {
    // given
    String token = TestTokens.unsigned(TestTokens.validClaims().build());

    // when
    Throwable thrown = catchThrowable(() -> decoder.decode(token));

    // then
    assertThat(thrown).isInstanceOf(BadJwtException.class);
  }

  @Test
  void RS256_토큰은_거절된다() {
    // given
    String token = TestTokens.rs256(TestTokens.validClaims().build());

    // when
    Throwable thrown = catchThrowable(() -> decoder.decode(token));

    // then
    assertThat(thrown).isInstanceOf(BadJwtException.class);
  }

  @Test
  void 형식이_깨진_토큰은_거절된다() {
    // given
    String token = "not-a-jwt";

    // when
    Throwable thrown = catchThrowable(() -> decoder.decode(token));

    // then
    assertThat(thrown).isInstanceOf(BadJwtException.class);
  }

  @Test
  void role이_INVESTOR여도_aud가_issuer나_broker인_토큰은_만료가_아닌_검증_오류로_거절된다() {
    // given
    String issuerToken =
        TestTokens.hs256(TestTokens.validClaims().audience("issuer").build(), TestTokens.SECRET);
    String brokerToken =
        TestTokens.hs256(TestTokens.validClaims().audience("broker").build(), TestTokens.SECRET);

    // when
    Throwable issuerThrown = catchThrowable(() -> decoder.decode(issuerToken));
    Throwable brokerThrown = catchThrowable(() -> decoder.decode(brokerToken));

    // then
    assertNotExpiredValidationFailure(issuerThrown);
    assertNotExpiredValidationFailure(brokerThrown);
  }

  @Test
  void 같은_키로_issuer나_broker가_발급한_토큰은_만료가_아닌_검증_오류로_거절된다() {
    // given
    String issuerToken = TestTokens.issuerIssued();
    String brokerToken = TestTokens.brokerIssued();

    // when
    Throwable issuerThrown = catchThrowable(() -> decoder.decode(issuerToken));
    Throwable brokerThrown = catchThrowable(() -> decoder.decode(brokerToken));

    // then
    assertNotExpiredValidationFailure(issuerThrown);
    assertNotExpiredValidationFailure(brokerThrown);
  }

  @ParameterizedTest
  @ValueSource(strings = {"USER", "STAFF"})
  void aud가_mts여도_role이_issuer의_USER나_broker의_STAFF면_거절된다(String role) {
    // given
    String token =
        TestTokens.hs256(TestTokens.validClaims().claim("role", role).build(), TestTokens.SECRET);

    // when
    Throwable thrown = catchThrowable(() -> decoder.decode(token));

    // then
    assertNotExpiredValidationFailure(thrown);
  }

  @Test
  void aud가_없는_토큰은_거절된다() {
    // given
    String token =
        TestTokens.hs256(
            TestTokens.validClaims().audience((String) null).build(), TestTokens.SECRET);

    // when
    Throwable thrown = catchThrowable(() -> decoder.decode(token));

    // then
    assertNotExpiredValidationFailure(thrown);
  }

  @Test
  void exp가_없는_토큰은_거절된다() {
    // given
    String token =
        TestTokens.hs256(TestTokens.validClaims().expirationTime(null).build(), TestTokens.SECRET);

    // when
    Throwable thrown = catchThrowable(() -> decoder.decode(token));

    // then
    assertNotExpiredValidationFailure(thrown);
  }

  @Test
  void sub가_없는_토큰은_거절된다() {
    // given
    JWTClaimsSet claims = TestTokens.validClaims().subject(null).build();
    String token = TestTokens.hs256(claims, TestTokens.SECRET);

    // when
    Throwable thrown = catchThrowable(() -> decoder.decode(token));

    // then
    assertNotExpiredValidationFailure(thrown);
  }

  @ParameterizedTest
  @MethodSource("invalidSubjects")
  void sub가_1_이상의_정수_문자열이_아니면_거절된다(Object subject) {
    // given
    String token =
        TestTokens.hs256(TestTokens.validClaims().claim("sub", subject).build(), TestTokens.SECRET);

    // when
    Throwable thrown = catchThrowable(() -> decoder.decode(token));

    // then
    assertRejectedAsInvalid(thrown);
  }

  static Stream<Object> invalidSubjects() {
    return Stream.of(" ", "abc", "1a", "0", "-1", "1.5", "99999999999999999999", 1, true);
  }

  @ParameterizedTest
  @MethodSource("invalidRoles")
  void role이_UserRole에_있는_문자열이_아니면_거절된다(Object role) {
    // given
    String token =
        TestTokens.hs256(TestTokens.validClaims().claim("role", role).build(), TestTokens.SECRET);

    // when
    Throwable thrown = catchThrowable(() -> decoder.decode(token));

    // then
    assertNotExpiredValidationFailure(thrown);
  }

  static Stream<Object> invalidRoles() {
    return Stream.of("", "ADMIN", "investor", 1, List.of("INVESTOR"), Map.of("name", "INVESTOR"));
  }

  @Test
  void role이_없으면_거절된다() {
    // given
    String token =
        TestTokens.hs256(TestTokens.validClaims().claim("role", null).build(), TestTokens.SECRET);

    // when
    Throwable thrown = catchThrowable(() -> decoder.decode(token));

    // then
    assertNotExpiredValidationFailure(thrown);
  }

  @Test
  void nbf가_1초_뒤면_거절된다() {
    // given
    String token = tokenWithNotBefore(TestTokens.NOW.plusSeconds(1));

    // when
    Throwable thrown = catchThrowable(() -> decoder.decode(token));

    // then
    assertNotExpiredValidationFailure(thrown);
  }

  @Test
  void nbf가_현재_시각이면_통과한다() {
    // given
    String token = tokenWithNotBefore(TestTokens.NOW);

    // when
    Jwt jwt = decoder.decode(token);

    // then
    assertThat(jwt.getNotBefore()).isEqualTo(TestTokens.NOW);
  }

  @Test
  void nbf가_과거면_통과한다() {
    // given
    String token = tokenWithNotBefore(TestTokens.NOW.minusSeconds(1));

    // when
    Jwt jwt = decoder.decode(token);

    // then
    assertThat(jwt.getSubject()).isEqualTo("1");
  }

  @Test
  void nbf가_없으면_통과한다() {
    // given
    String token = TestTokens.valid();

    // when
    Jwt jwt = decoder.decode(token);

    // then
    assertThat(jwt.getNotBefore()).isNull();
  }

  private static String tokenWithNotBefore(Instant notBefore) {
    return TestTokens.hs256(
        TestTokens.validClaims().notBeforeTime(Date.from(notBefore)).build(), TestTokens.SECRET);
  }

  // 타입이 틀린 등록 클레임은 Nimbus가 파싱 단계에서 먼저 막는다. 어느 쪽이든 만료가 아닌 토큰 오류(AUTH-004)다.
  private void assertRejectedAsInvalid(Throwable thrown) {
    assertThat(thrown).isInstanceOf(BadJwtException.class);
    if (thrown instanceof JwtValidationException validation) {
      assertThat(validation.getErrors())
          .extracting(OAuth2Error::getErrorCode)
          .doesNotContain(JwtExpiryValidator.EXPIRED_ERROR_CODE);
    }
  }

  private void assertNotExpiredValidationFailure(Throwable thrown) {
    assertThat(thrown)
        .isInstanceOfSatisfying(
            JwtValidationException.class,
            e ->
                assertThat(e.getErrors())
                    .extracting(OAuth2Error::getErrorCode)
                    .isNotEmpty()
                    .doesNotContain(JwtExpiryValidator.EXPIRED_ERROR_CODE));
  }
}
