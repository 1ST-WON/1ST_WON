package com.woncoin.mts.auth.service;

import com.woncoin.common.exception.ErrorCode;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;

@Getter
@RequiredArgsConstructor
public enum PasskeyErrorCode implements ErrorCode {
  REJECTED(HttpStatus.UNAUTHORIZED, "PASSKEY-001", "패스키 인증에 실패했어요. 다시 시도하거나 아이디로 로그인해 주세요."),
  UNAVAILABLE(HttpStatus.SERVICE_UNAVAILABLE, "PASSKEY-002", "지금은 패스키를 사용할 수 없어요. 아이디로 로그인해 주세요.");

  private final HttpStatus status;
  private final String code;
  private final String detail;
}
