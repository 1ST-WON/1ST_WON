package com.woncoin.broker.account.service;

import com.woncoin.common.exception.ErrorCode;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;

@Getter
@RequiredArgsConstructor
public enum InvestorSetupErrorCode implements ErrorCode {
  NOT_FOUND(HttpStatus.NOT_FOUND, "COMMON-004", "투자자 또는 증권계좌를 찾을 수 없습니다."),
  ACCOUNT_INACTIVE(HttpStatus.CONFLICT, "COMMON-005", "활성 증권계좌에만 데모 주소를 연결할 수 있습니다."),
  BINDING_CONFLICT(HttpStatus.CONFLICT, "COMMON-005", "이 체인의 계좌 또는 주소에 활성 매핑이 있습니다."),
  WALLET_NOT_CONFIGURED(HttpStatus.SERVICE_UNAVAILABLE, "COMMON-009", "계좌의 데모 키스토어를 사용할 수 없습니다."),
  WALLET_MISMATCH(HttpStatus.UNPROCESSABLE_CONTENT, "IDENTITY-005", "해당 계좌의 데모 주소 소유를 확인할 수 없습니다.");

  private final HttpStatus status;
  private final String code;
  private final String detail;
}
