package com.woncoin.issuer.global.security;

import java.util.Map;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class TestProtectedController {

  @GetMapping("/api/v1/issuer/__test")
  public Map<String, String> me(@AuthenticationPrincipal Jwt jwt) {
    return Map.of("userId", jwt.getSubject(), "role", jwt.getClaimAsString("role"));
  }
}
