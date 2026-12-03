package com.woncoin.issuer.company;

import com.woncoin.common.exception.ErrorCode;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;

@Getter
@RequiredArgsConstructor
public enum CompanyErrorCode implements ErrorCode {
  DUPLICATE_BUSINESS_NUMBER(HttpStatus.CONFLICT, "COMPANY-001", "이미 등록된 사업자등록번호입니다."),
  COMPANY_LIMIT_EXCEEDED(HttpStatus.CONFLICT, "COMPANY-002", "한 사용자가 등록할 수 있는 기업 수를 넘었습니다.");

  private final HttpStatus status;
  private final String code;
  private final String detail;
}
