package com.woncoin.issuer.auth.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.security.AuthErrorCode;
import com.woncoin.common.security.IssuedToken;
import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.issuer.auth.dto.LoginRequest;
import com.woncoin.issuer.auth.dto.LoginResponse;
import com.woncoin.issuer.auth.dto.MeResponse;
import com.woncoin.issuer.auth.dto.RegisterRequest;
import com.woncoin.issuer.auth.dto.RegisterResponse;
import com.woncoin.issuer.auth.entity.User;
import com.woncoin.issuer.auth.entity.UserRole;
import com.woncoin.issuer.auth.entity.UserStatus;
import com.woncoin.issuer.auth.repository.UserRepository;
import java.nio.charset.StandardCharsets;
import lombok.RequiredArgsConstructor;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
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

  private static final String LOGIN_ID_UNIQUE_CONSTRAINT = "uk_users_login_id";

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

  @Transactional
  public RegisterResponse register(RegisterRequest request) {
    if (userRepository.existsByLoginId(request.loginId())) {
      throw new BusinessException(AuthErrorCode.DUPLICATE_LOGIN_ID);
    }
    User user =
        User.builder()
            .loginId(request.loginId())
            .role(UserRole.USER)
            .status(UserStatus.ACTIVE)
            .passwordHash(passwordEncoder.encode(request.password()))
            .build();

    // 미리 조회는 빠른 거절용이다. 동시 요청은 둘 다 통과할 수 있어 중복의 최종 판정은 DB UNIQUE 제약이 한다.
    try {
      User saved = userRepository.saveAndFlush(user);
      return new RegisterResponse(saved.getId().toString(), saved.getLoginId());
    } catch (DataIntegrityViolationException e) {
      if (violates(e, LOGIN_ID_UNIQUE_CONSTRAINT)) {
        throw new BusinessException(AuthErrorCode.DUPLICATE_LOGIN_ID, e);
      }
      throw e;
    }
  }

  private static boolean violates(DataIntegrityViolationException e, String constraintName) {
    for (Throwable cause = e; cause != null; cause = cause.getCause()) {
      if (cause instanceof ConstraintViolationException violation) {
        return constraintName.equalsIgnoreCase(violation.getConstraintName());
      }
    }
    return false;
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
