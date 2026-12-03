package com.woncoin.issuer.auth.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.never;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.ErrorCode;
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
import java.sql.SQLException;
import java.time.Instant;
import java.util.Optional;
import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

  private static final String LOGIN_ID = "ceo01";
  private static final String PASSWORD = "password1";
  private static final String HASH = "$2a$10$abcdefghijklmnopqrstuuJ8m6nOq8u8bq8bq8bq8bq8bq8bq8bq";

  @Mock private UserRepository userRepository;
  @Mock private PasswordEncoder passwordEncoder;
  @Mock private JwtTokenProvider jwtTokenProvider;

  @InjectMocks private AuthService authService;

  @Test
  void 활성_계정이_비밀번호를_맞히면_토큰과_만료_시각을_돌려준다() {
    // given
    Instant expiresAt = Instant.parse("2026-11-30T01:00:00Z");
    given(userRepository.findByLoginId(LOGIN_ID))
        .willReturn(Optional.of(user(UserStatus.ACTIVE, HASH)));
    given(passwordEncoder.matches(PASSWORD, HASH)).willReturn(true);
    given(jwtTokenProvider.issue(1L, "USER")).willReturn(new IssuedToken("token", expiresAt));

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

  @Test
  void 회원가입하면_USER_ACTIVE와_BCrypt_해시로_저장하고_userId와_loginId를_돌려준다() {
    // given
    given(userRepository.existsByLoginId(LOGIN_ID)).willReturn(false);
    given(passwordEncoder.encode(PASSWORD)).willReturn(HASH);
    given(userRepository.saveAndFlush(any(User.class))).willReturn(user(UserStatus.ACTIVE, HASH));

    // when
    RegisterResponse response = authService.register(new RegisterRequest(LOGIN_ID, PASSWORD));

    // then
    ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
    then(userRepository).should().saveAndFlush(saved.capture());
    assertThat(saved.getValue().getId()).isNull();
    assertThat(saved.getValue().getLoginId()).isEqualTo(LOGIN_ID);
    assertThat(saved.getValue().getRole()).isEqualTo(UserRole.USER);
    assertThat(saved.getValue().getStatus()).isEqualTo(UserStatus.ACTIVE);
    assertThat(saved.getValue().getPasswordHash()).isEqualTo(HASH);
    assertThat(response).isEqualTo(new RegisterResponse("1", LOGIN_ID));
  }

  @Test
  void 이미_있는_loginId로_회원가입하면_AUTH_006이고_해시도_저장도_하지_않는다() {
    // given
    given(userRepository.existsByLoginId(LOGIN_ID)).willReturn(true);

    // when
    Throwable thrown =
        catchThrowable(() -> authService.register(new RegisterRequest(LOGIN_ID, PASSWORD)));

    // then
    assertErrorCode(thrown, AuthErrorCode.DUPLICATE_LOGIN_ID);
    then(passwordEncoder).should(never()).encode(any());
    then(userRepository).should(never()).saveAndFlush(any());
  }

  @Test
  void 미리_조회는_통과했지만_저장에서_loginId_UNIQUE_위반이면_AUTH_006이다() {
    // given
    DataIntegrityViolationException violation = constraintViolation("uk_users_login_id");
    given(userRepository.existsByLoginId(LOGIN_ID)).willReturn(false);
    given(passwordEncoder.encode(PASSWORD)).willReturn(HASH);
    given(userRepository.saveAndFlush(any(User.class))).willThrow(violation);

    // when
    Throwable thrown =
        catchThrowable(() -> authService.register(new RegisterRequest(LOGIN_ID, PASSWORD)));

    // then
    assertErrorCode(thrown, AuthErrorCode.DUPLICATE_LOGIN_ID);
    assertThat(thrown).hasCause(violation);
  }

  @Test
  void 저장에서_loginId_UNIQUE가_아닌_제약_위반이면_변환하지_않고_그대로_던진다() {
    // given
    DataIntegrityViolationException violation = constraintViolation("ck_users_role");
    given(userRepository.existsByLoginId(LOGIN_ID)).willReturn(false);
    given(passwordEncoder.encode(PASSWORD)).willReturn(HASH);
    given(userRepository.saveAndFlush(any(User.class))).willThrow(violation);

    // when
    Throwable thrown =
        catchThrowable(() -> authService.register(new RegisterRequest(LOGIN_ID, PASSWORD)));

    // then
    assertThat(thrown).isSameAs(violation);
  }

  @Test
  void 내_정보_조회는_DB의_활성_사용자로_문자열_userId와_role_status를_돌려준다() {
    // given
    given(userRepository.findById(1L)).willReturn(Optional.of(user(UserStatus.ACTIVE, HASH)));

    // when
    MeResponse response = authService.me(1L);

    // then
    assertThat(response).isEqualTo(new MeResponse("1", UserRole.USER, UserStatus.ACTIVE));
  }

  @Test
  void 내_정보_조회에서_DB의_사용자가_비활성이면_AUTH_002다() {
    // given
    given(userRepository.findById(1L)).willReturn(Optional.of(user(UserStatus.INACTIVE, HASH)));

    // when
    Throwable thrown = catchThrowable(() -> authService.me(1L));

    // then
    assertErrorCode(thrown, AuthErrorCode.INACTIVE_ACCOUNT);
  }

  @Test
  void 내_정보_조회에서_토큰의_sub에_해당하는_사용자가_없으면_AUTH_004다() {
    // given
    given(userRepository.findById(999L)).willReturn(Optional.empty());

    // when
    Throwable thrown = catchThrowable(() -> authService.me(999L));

    // then
    assertErrorCode(thrown, AuthErrorCode.INVALID_TOKEN);
  }

  private static DataIntegrityViolationException constraintViolation(String constraintName) {
    return new DataIntegrityViolationException(
        "constraint violation",
        new ConstraintViolationException(
            "constraint violation", new SQLException("violation", "23505"), constraintName));
  }

  private static User user(UserStatus status, String passwordHash) {
    return User.builder()
        .id(1L)
        .loginId(LOGIN_ID)
        .role(UserRole.USER)
        .status(status)
        .passwordHash(passwordHash)
        .build();
  }

  private static void assertErrorCode(Throwable thrown, ErrorCode expected) {
    assertThat(thrown)
        .isInstanceOfSatisfying(
            BusinessException.class, e -> assertThat(e.getErrorCode()).isEqualTo(expected));
  }
}
