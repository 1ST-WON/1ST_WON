package com.woncoin.issuer.report.service;

import com.woncoin.common.exception.ErrorCode;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;

@Getter
@RequiredArgsConstructor
public enum IssuerReportErrorCode implements ErrorCode {
  BROKER_UNAVAILABLE(
      HttpStatus.SERVICE_UNAVAILABLE, "ISSUER-REPORT-001", "증권사 집계 조회를 일시적으로 사용할 수 없습니다.");

  private final HttpStatus status;
  private final String code;
  private final String detail;
}
