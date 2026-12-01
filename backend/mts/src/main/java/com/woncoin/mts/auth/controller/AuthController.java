package com.woncoin.mts.auth.controller;

import com.woncoin.mts.auth.dto.LoginRequest;
import com.woncoin.mts.auth.dto.LoginResponse;
import com.woncoin.mts.auth.dto.RegisterRequest;
import com.woncoin.mts.auth.dto.RegisterResponse;
import com.woncoin.mts.auth.service.AuthService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/mts/auth")
@RequiredArgsConstructor
public class AuthController {

  private final AuthService authService;

  @PostMapping("/login")
  public LoginResponse login(@Valid @RequestBody LoginRequest request) {
    return authService.login(request);
  }

  @PostMapping("/register")
  @ResponseStatus(HttpStatus.CREATED)
  public RegisterResponse register(@Valid @RequestBody RegisterRequest request) {
    return authService.register(request);
  }

  // ADR-89: 서버에 토큰 상태가 없어 무효화할 대상이 없다. 클라이언트가 토큰을 버린다.
  @PostMapping("/logout")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void logout() {}
}
