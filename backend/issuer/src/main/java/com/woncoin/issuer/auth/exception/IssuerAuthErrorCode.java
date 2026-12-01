package com.woncoin.issuer.auth.exception;

import com.woncoin.common.exception.ErrorCode;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;

@Getter
@RequiredArgsConstructor
public enum IssuerAuthErrorCode implements ErrorCode {
  DUPLICATE_LOGIN_ID(HttpStatus.CONFLICT, "AUTH-006", "이미 사용 중인 아이디입니다.");

  private final HttpStatus status;
  private final String code;
  private final String detail;
}
