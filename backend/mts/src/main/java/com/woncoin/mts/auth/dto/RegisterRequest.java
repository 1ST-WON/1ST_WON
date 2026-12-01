package com.woncoin.mts.auth.dto;

import com.woncoin.common.validation.MaxUtf8Bytes;
import jakarta.validation.constraints.NotBlank;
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
        String password,
    @NotBlank @Size(max = 50) @Pattern(regexp = "^\\P{Cntrl}+$") String name) {

  // record 기본 toString은 모든 필드를 그대로 내보낸다. 비밀번호와 개인정보(이름)가 로그·예외 메시지로 새어 나가지 않게 가린다.
  @Override
  public String toString() {
    return "RegisterRequest[loginId=" + loginId + ", password=****, name=****]";
  }
}
