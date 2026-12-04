package com.woncoin.mts.auth.controller;

import com.woncoin.mts.auth.dto.MeResponse;
import com.woncoin.mts.auth.service.AuthService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class CurrentUserController {

  private final AuthService authService;

  @GetMapping("/api/v1/auth/me")
  public MeResponse me(@AuthenticationPrincipal Jwt jwt) {
    return authService.me(Long.parseLong(jwt.getSubject()));
  }
}
