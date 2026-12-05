package com.woncoin.broker.auth.service;

import com.woncoin.broker.auth.dto.LoginRequest;
import com.woncoin.broker.auth.dto.LoginResponse;
import com.woncoin.broker.auth.dto.MeResponse;
import com.woncoin.broker.auth.entity.User;
import com.woncoin.broker.auth.repository.UserRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.security.AuthErrorCode;
import com.woncoin.common.security.IssuedToken;
import com.woncoin.common.security.JwtTokenProvider;
import java.nio.charset.StandardCharsets;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AuthService {

  // 계정이 없거나 해시가 없어도 BCrypt 비교를 한 번 해서 응답 시간으로 계정 존재 여부가 드러나지 않게 한다.
  static final String DUMMY_PASSWORD_HASH =
      "$2a$10$Uhs8R3gK90yK6OWVay9CiujhP9mLSQT.iUTcVoNHB3/shHmikPWq.";

  private static final int BCRYPT_MAX_PASSWORD_BYTES = 72;

  private final UserRepository userRepository;
  private final PasswordEncoder passwordEncoder;
  private final JwtTokenProvider jwtTokenProvider;

  @Transactional(readOnly = true)
  public LoginResponse login(LoginRequest request) {
    return authenticate(request).response();
  }

  @Transactional(readOnly = true)
  public AuthenticatedLogin authenticate(LoginRequest request) {
    User user = userRepository.findByLoginId(request.loginId()).orElse(null);
    boolean hasHash = user != null && user.getPasswordHash() != null;
    String hash = hasHash ? user.getPasswordHash() : DUMMY_PASSWORD_HASH;

    boolean matched = passwordMatches(request.password(), hash);
    if (!hasHash || !matched) {
      throw new BusinessException(AuthErrorCode.LOGIN_FAILED);
    }
    if (!user.isActive()) {
      throw new BusinessException(AuthErrorCode.INACTIVE_ACCOUNT);
    }

    IssuedToken token = jwtTokenProvider.issue(user.getId(), user.getRole().name());
    return new AuthenticatedLogin(
        user.getId(), new LoginResponse(token.value(), token.expiresAt()));
  }

  public record AuthenticatedLogin(long userId, LoginResponse response) {}

  @Transactional(readOnly = true)
  public MeResponse me(long userId) {
    User user =
        userRepository
            .findById(userId)
            .orElseThrow(() -> new BusinessException(AuthErrorCode.INVALID_TOKEN));
    if (!user.isActive()) {
      throw new BusinessException(AuthErrorCode.INACTIVE_ACCOUNT);
    }
    return new MeResponse(user.getId().toString(), user.getRole(), user.getStatus());
  }

  private boolean passwordMatches(String rawPassword, String hash) {
    // BCrypt는 72바이트를 넘는 입력에 예외를 던진다. 비교 시간은 맞추고 불일치로 처리한다.
    if (rawPassword.getBytes(StandardCharsets.UTF_8).length > BCRYPT_MAX_PASSWORD_BYTES) {
      passwordEncoder.matches("", hash);
      return false;
    }
    return passwordEncoder.matches(rawPassword, hash);
  }
}
