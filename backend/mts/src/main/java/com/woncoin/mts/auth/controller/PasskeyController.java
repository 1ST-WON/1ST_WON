package com.woncoin.mts.auth.controller;

import com.woncoin.mts.auth.dto.LoginResponse;
import com.woncoin.mts.auth.dto.PasskeyOptions;
import com.woncoin.mts.auth.dto.PasskeyRequest;
import com.woncoin.mts.auth.service.PasskeyService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/mts/auth/passkeys")
@RequiredArgsConstructor
public class PasskeyController {

  private final PasskeyService passkeys;

  @PostMapping("/registration/options")
  public PasskeyOptions registrationOptions(@AuthenticationPrincipal Jwt jwt) {
    return passkeys.registrationOptions(Long.parseLong(jwt.getSubject()));
  }

  @PostMapping("/registration/verify")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void register(
      @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody PasskeyRequest request) {
    passkeys.register(Long.parseLong(jwt.getSubject()), request);
  }

  @PostMapping("/authentication/options")
  public PasskeyOptions authenticationOptions() {
    return passkeys.authenticationOptions();
  }

  @PostMapping("/authentication/verify")
  public LoginResponse login(@Valid @RequestBody PasskeyRequest request) {
    return passkeys.login(request);
  }
}
