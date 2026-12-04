package com.woncoin.broker.auth.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.never;

import com.woncoin.broker.auth.dto.LoginRequest;
import com.woncoin.broker.auth.dto.LoginResponse;
import com.woncoin.broker.auth.entity.User;
import com.woncoin.broker.auth.entity.UserRole;
import com.woncoin.broker.auth.entity.UserStatus;
import com.woncoin.broker.auth.repository.UserRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.security.AuthErrorCode;
import com.woncoin.common.security.IssuedToken;
import com.woncoin.common.security.JwtTokenProvider;
import java.time.Instant;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

  private static final String LOGIN_ID = "staff01";
  private static final String PASSWORD = "password1";
  private static final String HASH = "$2a$10$abcdefghijklmnopqrstuuJ8m6nOq8u8bq8bq8bq8bq8bq8bq8bq";

  @Mock private UserRepository userRepository;
  @Mock private PasswordEncoder passwordEncoder;
  @Mock private JwtTokenProvider jwtTokenProvider;

  @InjectMocks private AuthService authService;

  @Test
  void 현재_직원의_정보를_조회한다() {
    // given
    given(userRepository.findById(1L)).willReturn(Optional.of(user(UserStatus.ACTIVE, HASH)));

    // when
    var result = authService.me(1L);

    // then
    assertThat(result.userId()).isEqualTo("1");
    assertThat(result.role()).isEqualTo(UserRole.STAFF);
    assertThat(result.status()).isEqualTo(UserStatus.ACTIVE);
  }

  @Test
  void 비활성_계정과_없는_계정은_조회할_수_없다() {
    // given
    given(userRepository.findById(1L)).willReturn(Optional.of(user(UserStatus.INACTIVE, HASH)));
    given(userRepository.findById(2L)).willReturn(Optional.empty());

    // when
    var inactive = catchThrowable(() -> authService.me(1L));
    var missing = catchThrowable(() -> authService.me(2L));

    // then
    assertErrorCode(inactive, AuthErrorCode.INACTIVE_ACCOUNT);
    assertErrorCode(missing, AuthErrorCode.INVALID_TOKEN);
  }

  @Test
  void 활성_계정이_비밀번호를_맞히면_토큰과_만료_시각을_돌려준다() {
    // given
    Instant expiresAt = Instant.parse("2026-11-30T01:00:00Z");
    given(userRepository.findByLoginId(LOGIN_ID))
        .willReturn(Optional.of(user(UserStatus.ACTIVE, HASH)));
    given(passwordEncoder.matches(PASSWORD, HASH)).willReturn(true);
    given(jwtTokenProvider.issue(1L, "STAFF")).willReturn(new IssuedToken("token", expiresAt));

    // when
    LoginResponse response = authService.login(new LoginRequest(LOGIN_ID, PASSWORD));

    // then
    assertThat(response.accessToken()).isEqualTo("token");
    assertThat(response.expiresAt()).isEqualTo(expiresAt);
  }

  @Test
  void 비밀번호가_틀리면_AUTH_001이고_토큰을_발급하지_않는다() {
    // given
    given(userRepository.findByLoginId(LOGIN_ID))
        .willReturn(Optional.of(user(UserStatus.ACTIVE, HASH)));
    given(passwordEncoder.matches(PASSWORD, HASH)).willReturn(false);

    // when
    Throwable thrown =
        catchThrowable(() -> authService.login(new LoginRequest(LOGIN_ID, PASSWORD)));

    // then
    assertErrorCode(thrown, AuthErrorCode.LOGIN_FAILED);
    then(jwtTokenProvider).should(never()).issue(anyLong(), anyString());
  }

  @Test
  void 없는_loginId면_가짜_해시와_비교한_뒤_AUTH_001이다() {
    // given
    given(userRepository.findByLoginId(LOGIN_ID)).willReturn(Optional.empty());

    // when
    Throwable thrown =
        catchThrowable(() -> authService.login(new LoginRequest(LOGIN_ID, PASSWORD)));

    // then
    assertErrorCode(thrown, AuthErrorCode.LOGIN_FAILED);
    then(passwordEncoder).should().matches(PASSWORD, AuthService.DUMMY_PASSWORD_HASH);
    then(jwtTokenProvider).should(never()).issue(anyLong(), anyString());
  }

  @Test
  void 비활성_계정이_비밀번호를_맞히면_AUTH_002다() {
    // given
    given(userRepository.findByLoginId(LOGIN_ID))
        .willReturn(Optional.of(user(UserStatus.INACTIVE, HASH)));
    given(passwordEncoder.matches(PASSWORD, HASH)).willReturn(true);

    // when
    Throwable thrown =
        catchThrowable(() -> authService.login(new LoginRequest(LOGIN_ID, PASSWORD)));

    // then
    assertErrorCode(thrown, AuthErrorCode.INACTIVE_ACCOUNT);
    then(jwtTokenProvider).should(never()).issue(anyLong(), anyString());
  }

  @Test
  void 비활성_계정이_비밀번호를_틀리면_AUTH_001이다() {
    // given
    given(userRepository.findByLoginId(LOGIN_ID))
        .willReturn(Optional.of(user(UserStatus.INACTIVE, HASH)));
    given(passwordEncoder.matches(PASSWORD, HASH)).willReturn(false);

    // when
    Throwable thrown =
        catchThrowable(() -> authService.login(new LoginRequest(LOGIN_ID, PASSWORD)));

    // then
    assertErrorCode(thrown, AuthErrorCode.LOGIN_FAILED);
  }

  @Test
  void password_hash가_NULL이면_가짜_해시와_비교한_뒤_AUTH_001이다() {
    // given
    given(userRepository.findByLoginId(LOGIN_ID))
        .willReturn(Optional.of(user(UserStatus.ACTIVE, null)));

    // when
    Throwable thrown =
        catchThrowable(() -> authService.login(new LoginRequest(LOGIN_ID, PASSWORD)));

    // then
    assertErrorCode(thrown, AuthErrorCode.LOGIN_FAILED);
    then(passwordEncoder).should().matches(PASSWORD, AuthService.DUMMY_PASSWORD_HASH);
    then(passwordEncoder).should(never()).matches(any(), isNull());
  }

  @Test
  void 없는_loginId면_가짜_해시_비교가_true여도_AUTH_001이고_토큰을_발급하지_않는다() {
    // given
    given(userRepository.findByLoginId(LOGIN_ID)).willReturn(Optional.empty());
    given(passwordEncoder.matches(PASSWORD, AuthService.DUMMY_PASSWORD_HASH)).willReturn(true);

    // when
    Throwable thrown =
        catchThrowable(() -> authService.login(new LoginRequest(LOGIN_ID, PASSWORD)));

    // then
    assertErrorCode(thrown, AuthErrorCode.LOGIN_FAILED);
    then(jwtTokenProvider).should(never()).issue(anyLong(), anyString());
  }

  @Test
  void password_hash가_NULL이면_가짜_해시_비교가_true여도_AUTH_001이고_토큰을_발급하지_않는다() {
    // given
    given(userRepository.findByLoginId(LOGIN_ID))
        .willReturn(Optional.of(user(UserStatus.ACTIVE, null)));
    given(passwordEncoder.matches(PASSWORD, AuthService.DUMMY_PASSWORD_HASH)).willReturn(true);

    // when
    Throwable thrown =
        catchThrowable(() -> authService.login(new LoginRequest(LOGIN_ID, PASSWORD)));

    // then
    assertErrorCode(thrown, AuthErrorCode.LOGIN_FAILED);
    then(jwtTokenProvider).should(never()).issue(anyLong(), anyString());
  }

  @Test
  void 비밀번호가_64자_이하지만_72바이트를_넘으면_500이_아니라_AUTH_001이다() {
    // given
    String longPassword = "가".repeat(25);
    BCryptPasswordEncoder realEncoder = new BCryptPasswordEncoder();
    AuthService service = new AuthService(userRepository, realEncoder, jwtTokenProvider);
    given(userRepository.findByLoginId(LOGIN_ID))
        .willReturn(Optional.of(user(UserStatus.ACTIVE, realEncoder.encode(PASSWORD))));

    // when
    Throwable thrown =
        catchThrowable(() -> service.login(new LoginRequest(LOGIN_ID, longPassword)));

    // then
    assertErrorCode(thrown, AuthErrorCode.LOGIN_FAILED);
  }

  private static User user(UserStatus status, String passwordHash) {
    return User.builder()
        .id(1L)
        .loginId(LOGIN_ID)
        .role(UserRole.STAFF)
        .status(status)
        .passwordHash(passwordHash)
        .build();
  }

  private static void assertErrorCode(Throwable thrown, AuthErrorCode expected) {
    assertThat(thrown)
        .isInstanceOfSatisfying(
            BusinessException.class, e -> assertThat(e.getErrorCode()).isEqualTo(expected));
  }
}
