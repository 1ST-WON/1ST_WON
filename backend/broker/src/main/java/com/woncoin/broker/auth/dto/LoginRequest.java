package com.woncoin.broker.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LoginRequest(
    @NotBlank @Size(max = 20) String loginId, @NotBlank @Size(max = 64) String password) {

  // record 기본 toString은 모든 필드를 그대로 내보내서 로그·예외 메시지로 비밀번호가 새어 나갈 수 있다.
  @Override
  public String toString() {
    return "LoginRequest[loginId=" + loginId + ", password=****]";
  }
}
