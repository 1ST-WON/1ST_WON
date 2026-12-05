package com.woncoin.common.exception;

import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;

@Getter
@RequiredArgsConstructor
public enum CommonErrorCode implements ErrorCode {
  INVALID_INPUT(HttpStatus.BAD_REQUEST, "COMMON-001", "입력값을 확인하세요."),
  UNSUPPORTED_MEDIA_TYPE(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "COMMON-002", "지원하지 않는 요청 형식입니다."),
  ACCESS_DENIED(HttpStatus.FORBIDDEN, "COMMON-003", "접근 권한이 없습니다."),
  NOT_FOUND(HttpStatus.NOT_FOUND, "COMMON-004", "요청한 리소스를 찾을 수 없습니다."),
  STATE_CONFLICT(HttpStatus.CONFLICT, "COMMON-005", "대상의 상태나 버전이 바뀌었습니다. 최신 정보를 확인한 뒤 다시 시도하세요."),
  IDEMPOTENCY_KEY_CONFLICT(HttpStatus.CONFLICT, "COMMON-006", "같은 멱등 키가 다른 요청에 사용됐습니다."),
  BUSINESS_RULE_VIOLATION(HttpStatus.UNPROCESSABLE_CONTENT, "COMMON-007", "업무 조건을 충족하지 않습니다."),
  SERVICE_UNAVAILABLE(
      HttpStatus.SERVICE_UNAVAILABLE, "COMMON-009", "일시적으로 서비스를 사용할 수 없습니다. 잠시 후 다시 시도하세요."),
  INTERNAL_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "COMMON-999", "일시적인 오류가 발생했습니다. 잠시 후 다시 시도하세요.");

  private final HttpStatus status;
  private final String code;
  private final String detail;
}
