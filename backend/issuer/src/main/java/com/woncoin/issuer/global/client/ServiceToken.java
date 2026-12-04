package com.woncoin.issuer.global.client;

// 길이만 보면 공백·제어 문자·비ASCII가 든 값이 헤더에 실리다 실패하고, 그 예외 메시지에 토큰이 그대로 들어간다.
public final class ServiceToken {

  private static final int MIN_LENGTH = 32;

  private ServiceToken() {}

  public static boolean usable(String token) {
    return token != null
        && token.length() >= MIN_LENGTH
        && token.chars().allMatch(c -> c >= 0x21 && c <= 0x7E);
  }
}
