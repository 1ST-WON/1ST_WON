package com.woncoin.issuer.auth.exception;

import com.woncoin.issuer.global.exception.ErrorCode;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;

@Getter
@RequiredArgsConstructor
public enum AuthErrorCode implements ErrorCode {
  LOGIN_FAILED(HttpStatus.UNAUTHORIZED, "AUTH-001", "아이디 또는 비밀번호가 올바르지 않습니다."),
  INACTIVE_ACCOUNT(HttpStatus.FORBIDDEN, "AUTH-002", "사용할 수 없는 계정입니다. 관리자에게 문의하세요."),
  AUTHENTICATION_REQUIRED(HttpStatus.UNAUTHORIZED, "AUTH-003", "로그인이 필요합니다."),
  INVALID_TOKEN(HttpStatus.UNAUTHORIZED, "AUTH-004", "인증 정보가 올바르지 않습니다. 다시 로그인하세요."),
  EXPIRED_TOKEN(HttpStatus.UNAUTHORIZED, "AUTH-005", "로그인이 만료되었습니다. 다시 로그인하세요."),
  DUPLICATE_LOGIN_ID(HttpStatus.CONFLICT, "AUTH-006", "이미 사용 중인 아이디입니다.");

  private final HttpStatus status;
  private final String code;
  private final String detail;
}
