package com.woncoin.issuer.auth.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.security.AuthErrorCode;
import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.issuer.auth.dto.LoginResponse;
import com.woncoin.issuer.auth.entity.User;
import com.woncoin.issuer.auth.repository.RefreshTokenRepository;
import com.woncoin.issuer.auth.repository.UserRepository;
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

// DB에는 SHA-256 해시만 둔다. 원문과 해시 모두 로그·예외 메시지에 넣지 않는다.
@Service
@RequiredArgsConstructor
public class RefreshTokenService {
  private static final Duration LIFETIME = Duration.ofHours(8);
  private static final Pattern TOKEN_FORMAT = Pattern.compile("[A-Za-z0-9_-]{43}");
  private static final SecureRandom RANDOM = new SecureRandom();
  private final RefreshTokenRepository repository;
  private final UserRepository userRepository;
  private final JwtTokenProvider jwtTokenProvider;
  private final Clock clock;

  @Transactional
  public CookieGrant issue(long userId) {
    Instant now = clock.instant();
    var grant = new CookieGrant(randomToken(), now.plus(LIFETIME));
    repository.save(userId, hash(grant.value()), now, grant.expiresAt());
    return grant;
  }

  // 재사용 감지·비활성 사용자의 폐기는 거절 응답과 함께 남아야 해서 업무 예외로는 롤백하지 않는다.
  @Transactional(noRollbackFor = BusinessException.class)
  public Rotation refresh(String current) {
    if (!valid(current)) throw new BusinessException(AuthErrorCode.INVALID_TOKEN);
    String currentHash = hash(current);
    String next = randomToken();
    var grant = repository.rotate(currentHash, hash(next), clock.instant()).orElse(null);
    if (grant == null) {
      repository.findRotatedOwner(currentHash).ifPresent(repository::revokeAll);
      throw new BusinessException(AuthErrorCode.INVALID_TOKEN);
    }
    User user =
        userRepository
            .findById(grant.userId())
            .orElseThrow(() -> new BusinessException(AuthErrorCode.INVALID_TOKEN));
    if (!user.isActive()) {
      repository.revokeAll(grant.userId());
      throw new BusinessException(AuthErrorCode.INACTIVE_ACCOUNT);
    }
    var access = jwtTokenProvider.issue(grant.userId(), user.getRole().name());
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
