package com.woncoin.broker.offering.service;

import com.woncoin.common.exception.ErrorCode;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;

@Getter
@RequiredArgsConstructor
enum OfferingErrorCode implements ErrorCode {
  NOT_FOUND(HttpStatus.NOT_FOUND, "COMMON-004", "공모 또는 발행 신청을 찾을 수 없습니다."),
  CONFLICT(HttpStatus.CONFLICT, "COMMON-005", "공모 상태 또는 버전이 일치하지 않습니다."),
  REQUIREMENTS_NOT_MET(HttpStatus.UNPROCESSABLE_CONTENT, "COMMON-007", "공모 요건이 충족되지 않았습니다.");

  private final HttpStatus status;
  private final String code;
  private final String detail;
}
