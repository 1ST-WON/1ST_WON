package com.woncoin.issuer.global.exception;

import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;

@Getter
@RequiredArgsConstructor
public enum CommonErrorCode implements ErrorCode {
  INVALID_INPUT(HttpStatus.BAD_REQUEST, "COMMON-001", "입력값을 확인하세요."),
  UNSUPPORTED_MEDIA_TYPE(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "COMMON-002", "지원하지 않는 요청 형식입니다."),
  ACCESS_DENIED(HttpStatus.FORBIDDEN, "COMMON-003", "접근 권한이 없습니다.");

  private final HttpStatus status;
  private final String code;
  private final String detail;
}
