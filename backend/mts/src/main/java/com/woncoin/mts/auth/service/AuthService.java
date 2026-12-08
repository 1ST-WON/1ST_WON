package com.woncoin.mts.auth.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.security.AuthErrorCode;
import com.woncoin.common.security.IssuedToken;
import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.mts.auth.dto.LoginRequest;
import com.woncoin.mts.auth.dto.LoginResponse;
import com.woncoin.mts.auth.dto.MeResponse;
import com.woncoin.mts.auth.dto.RegisterRequest;
import com.woncoin.mts.auth.dto.RegisterResponse;
import com.woncoin.mts.auth.entity.Investor;
import com.woncoin.mts.auth.entity.InvestorStatus;
import com.woncoin.mts.auth.entity.User;
import com.woncoin.mts.auth.entity.UserRole;
import com.woncoin.mts.auth.entity.UserStatus;
import com.woncoin.mts.auth.repository.InvestorRepository;
import com.woncoin.mts.auth.repository.UserRepository;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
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
  private final InvestorRepository investorRepository;
  private final PasswordEncoder passwordEncoder;
  private final JwtTokenProvider jwtTokenProvider;

  @Transactional(readOnly = true)
  public LoginResponse login(LoginRequest request) {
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

    return issueToken(user);
  }

  LoginResponse issueToken(User user) {
    IssuedToken token = jwtTokenProvider.issue(user.getId(), user.getRole().name());
    return new LoginResponse(token.value(), token.expiresAt());
  }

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
            .role(UserRole.INVESTOR)
            .status(UserStatus.ACTIVE)
            .passwordHash(passwordEncoder.encode(request.password()))
            .build();

    // 미리 조회는 빠른 거절용이다. 동시 요청은 둘 다 통과할 수 있어 중복의 최종 판정은 DB UNIQUE 제약이 한다.
    // users와 investors는 이 트랜잭션 하나로 저장해서 어느 쪽이 실패해도 둘 다 남지 않는다.
    try {
      User savedUser = userRepository.saveAndFlush(user);
      Investor investor =
          Investor.builder()
              .userId(savedUser.getId())
              .customerCode(customerCode(investorRepository.nextCustomerCodeSequence()))
              .name(request.name())
              .status(InvestorStatus.ACTIVE)
              .build();
      Investor savedInvestor = investorRepository.saveAndFlush(investor);
      return new RegisterResponse(
          savedUser.getId(), savedInvestor.getId(), savedInvestor.getStatus().name());
    } catch (DataIntegrityViolationException e) {
      if (violates(e, LOGIN_ID_UNIQUE_CONSTRAINT)) {
        throw new BusinessException(AuthErrorCode.DUPLICATE_LOGIN_ID, e);
      }
      throw e;
    }
  }

  // 고객번호는 개인정보에서 만들지 않고 전용 시퀀스 번호로만 만든다. 사전 등록 투자자도 같은 시퀀스를 써야 겹치지 않는다.
  static String customerCode(long sequence) {
    return String.format(Locale.ROOT, "C%09d", sequence);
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
