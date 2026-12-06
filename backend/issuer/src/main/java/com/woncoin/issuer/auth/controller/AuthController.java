package com.woncoin.issuer.auth.controller;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.issuer.auth.dto.LoginRequest;
import com.woncoin.issuer.auth.dto.LoginResponse;
import com.woncoin.issuer.auth.dto.MeResponse;
import com.woncoin.issuer.auth.dto.RegisterRequest;
import com.woncoin.issuer.auth.dto.RegisterResponse;
import com.woncoin.issuer.auth.service.AuthService;
import com.woncoin.issuer.auth.service.RefreshTokenService;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.time.Clock;
import java.time.Duration;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

// refresh 쿠키는 브라우저 헤더(X-Issuer-Auth: browser)가 있을 때만 주고받는다. 다른 사이트의 폼·링크는 이 헤더를 붙일 수 없어
// SameSite=Strict와 함께 CSRF를 막는다. 쿠키 경로는 백엔드 기준이고 nginx·vite 프록시가 /issuer/api 아래로 바꾼다.
@RestController
@RequestMapping("/api/v1/issuer/auth")
@RequiredArgsConstructor
public class AuthController {
  private static final String COOKIE = "__Secure-issuer_refresh";
  private static final String AUTH_PATH = "/api/v1/issuer/auth";
  private static final String BROWSER_HEADER = "X-Issuer-Auth";

  private final AuthService authService;
  private final RefreshTokenService refreshTokens;
  private final Clock clock;

  @PostMapping("/login")
  public LoginResponse login(
      @Valid @RequestBody LoginRequest request,
      @RequestHeader(value = BROWSER_HEADER, required = false) String browser,
      HttpServletResponse response) {
    response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
    if (browser == null) return authService.login(request);
    requireBrowser(browser);
    var login = authService.authenticate(request);
    setCookie(response, refreshTokens.issue(login.userId()));
    return login.response();
  }

  @PostMapping("/refresh")
  public LoginResponse refresh(
      @RequestHeader(value = BROWSER_HEADER, required = false) String browser,
      @CookieValue(value = COOKIE, required = false) String token,
      HttpServletResponse response) {
    requireBrowser(browser);
    response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
    var rotation = refreshTokens.refresh(token);
    setCookie(response, rotation.cookie());
    return rotation.response();
  }

  @GetMapping("/me")
  public MeResponse me(@AuthenticationPrincipal Jwt jwt) {
    return authService.me(Long.parseLong(jwt.getSubject()));
  }

  @PostMapping("/register")
  @ResponseStatus(HttpStatus.CREATED)
  public RegisterResponse register(@Valid @RequestBody RegisterRequest request) {
    return authService.register(request);
  }

  // access 토큰은 서버에 상태가 없어 클라이언트가 버린다(ADR-89). refresh 쿠키가 있으면 서버에서도 폐기한다.
  @PostMapping("/logout")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void logout(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader(value = BROWSER_HEADER, required = false) String browser,
      @CookieValue(value = COOKIE, required = false) String token,
      HttpServletResponse response) {
    if (token != null || browser != null) {
      requireBrowser(browser);
      refreshTokens.revoke(Long.parseLong(jwt.getSubject()), token);
      response.addHeader(HttpHeaders.SET_COOKIE, cookie("", Duration.ZERO).toString());
    }
  }

  private void setCookie(HttpServletResponse response, RefreshTokenService.CookieGrant grant) {
    var remaining = Duration.between(clock.instant(), grant.expiresAt());
    response.addHeader(
        HttpHeaders.SET_COOKIE,
        cookie(grant.value(), remaining.isNegative() ? Duration.ZERO : remaining).toString());
  }

  private static ResponseCookie cookie(String value, Duration age) {
    return ResponseCookie.from(COOKIE, value)
        .httpOnly(true)
        .secure(true)
        .sameSite("Strict")
        .path(AUTH_PATH)
        .maxAge(age)
        .build();
  }

  private static void requireBrowser(String header) {
    if (!"browser".equals(header)) throw new BusinessException(CommonErrorCode.ACCESS_DENIED);
  }
}
