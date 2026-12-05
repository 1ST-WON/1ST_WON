package com.woncoin.broker.auth.service;

import com.woncoin.broker.auth.dto.LoginResponse;
import com.woncoin.broker.auth.repository.RefreshTokenRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.security.AuthErrorCode;
import com.woncoin.common.security.JwtTokenProvider;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class RefreshTokenService {
  private static final Duration LIFETIME = Duration.ofHours(8);
  private static final Pattern TOKEN_FORMAT = Pattern.compile("[A-Za-z0-9_-]{43}");
  private static final SecureRandom RANDOM = new SecureRandom();
  private final RefreshTokenRepository repository;
  private final AuthService authService;
  private final JwtTokenProvider jwtTokenProvider;
  private final Clock clock;

  @Transactional
  public CookieGrant issue(long userId) {
    Instant now = clock.instant();
    var grant = new CookieGrant(randomToken(), now.plus(LIFETIME));
    repository.save(userId, hash(grant.value()), now, grant.expiresAt());
    return grant;
  }

  @Transactional
  public Rotation refresh(String current) {
    if (!valid(current)) throw new BusinessException(AuthErrorCode.INVALID_TOKEN);
    String next = randomToken();
    var grant =
        repository
            .rotate(hash(current), hash(next), clock.instant())
            .orElseThrow(() -> new BusinessException(AuthErrorCode.INVALID_TOKEN));
    var user = authService.me(grant.userId());
    var access = jwtTokenProvider.issue(grant.userId(), user.role().name());
    return new Rotation(
        new LoginResponse(access.value(), access.expiresAt()),
        new CookieGrant(next, grant.expiresAt()));
  }

  @Transactional
  public void revoke(long userId, String current) {
    if (valid(current)) repository.revoke(userId, hash(current));
  }

  private static boolean valid(String token) {
    return token != null && TOKEN_FORMAT.matcher(token).matches();
  }

  private static String randomToken() {
    byte[] bytes = new byte[32];
    RANDOM.nextBytes(bytes);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }

  private static String hash(String token) {
    try {
      return HexFormat.of()
          .formatHex(
              MessageDigest.getInstance("SHA-256")
                  .digest(token.getBytes(StandardCharsets.US_ASCII)));
    } catch (NoSuchAlgorithmException ex) {
      throw new IllegalStateException("SHA-256", ex);
    }
  }

  public record CookieGrant(String value, Instant expiresAt) {
    @Override
    public String toString() {
      return "CookieGrant[expiresAt=" + expiresAt + "]";
    }
  }

  public record Rotation(LoginResponse response, CookieGrant cookie) {}
}
