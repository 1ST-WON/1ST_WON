package com.woncoin.issuer.global.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;

import com.nimbusds.jwt.JWTClaimsSet;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import javax.crypto.SecretKey;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidationException;

class JwtTokenTest {

  private final JwtConfig jwtConfig = new JwtConfig();
  private final SecretKey secretKey = JwtConfig.createSecretKey(TestTokens.SECRET);
  private final JwtDecoder decoder = jwtConfig.jwtDecoder(secretKey, TestTokens.FIXED_CLOCK);
  private final JwtTokenProvider provider =
      new JwtTokenProvider(jwtConfig.jwtEncoder(secretKey), TestTokens.FIXED_CLOCK);

  @Test
  void 발급한_토큰에는_sub_aud_role_iat_exp가_들어가고_만료는_1시간_뒤다() {
    // given
    Instant expectedExpiresAt = Instant.parse("2026-11-30T01:00:00Z");

    // when
    IssuedToken issued = provider.issue(1L, "USER");

    // then
    Jwt jwt = decoder.decode(issued.value());
    assertThat(issued.expiresAt()).isEqualTo(expectedExpiresAt);
    assertThat(jwt.getSubject()).isEqualTo("1");
    assertThat(jwt.getAudience()).containsExactly("issuer");
    assertThat(jwt.getClaimAsString("role")).isEqualTo("USER");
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
  void aud가_broker나_mts인_토큰은_만료가_아닌_검증_오류로_거절된다() {
    // given
    String brokerToken =
        TestTokens.hs256(TestTokens.validClaims().audience("broker").build(), TestTokens.SECRET);
    String mtsToken =
        TestTokens.hs256(TestTokens.validClaims().audience("mts").build(), TestTokens.SECRET);

    // when
    Throwable brokerThrown = catchThrowable(() -> decoder.decode(brokerToken));
    Throwable mtsThrown = catchThrowable(() -> decoder.decode(mtsToken));

    // then
    assertNotExpiredValidationFailure(brokerThrown);
    assertNotExpiredValidationFailure(mtsThrown);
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
