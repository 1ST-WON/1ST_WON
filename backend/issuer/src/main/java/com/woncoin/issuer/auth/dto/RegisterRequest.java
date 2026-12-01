package com.woncoin.issuer.auth.dto;

import com.woncoin.issuer.global.validation.MaxUtf8Bytes;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record RegisterRequest(
    @NotNull @Pattern(regexp = "^[a-z][a-z0-9]{3,19}$") String loginId,
    @NotNull
        @Size(min = 8, max = 64)
        @Pattern(regexp = "^(?=.*[A-Za-z])(?=.*[0-9])[!-~]+$")
        // 지금 허용 문자(ASCII)로는 닿지 않지만, 허용 문자가 넓어져도 BCrypt 72바이트 한도를 넘는 값이 500이 되지 않게 막는다.
        @MaxUtf8Bytes(72)
        String password) {

  // record 기본 toString은 모든 필드를 그대로 내보내서 로그·예외 메시지로 비밀번호가 새어 나갈 수 있다.
  @Override
  public String toString() {
    return "RegisterRequest[loginId=" + loginId + ", password=****]";
  }
}
