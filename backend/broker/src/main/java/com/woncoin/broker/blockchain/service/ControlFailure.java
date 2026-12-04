package com.woncoin.broker.blockchain.service;

import com.woncoin.common.exception.ErrorCode;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;

@Getter
@RequiredArgsConstructor
enum ControlFailure implements ErrorCode {
  INVALID_DISPATCH(HttpStatus.UNPROCESSABLE_CONTENT, "COMMON-007", "저장된 업무와 전송 요청이 일치하지 않습니다."),
  CONFLICT(HttpStatus.CONFLICT, "COMMON-005", "작업과 현재 종목 상태가 일치하지 않습니다."),
  WALLET_MISSING(HttpStatus.UNPROCESSABLE_CONTENT, "IDENTITY-001", "활성 데모 주소 매핑이 필요합니다."),
  VERIFICATION_INVALID(HttpStatus.UNPROCESSABLE_CONTENT, "IDENTITY-002", "유효한 본인확인 검증 기록이 필요합니다."),
  CLAIM_MISSING(
      HttpStatus.UNPROCESSABLE_CONTENT, "IDENTITY-004", "시연용 ONCHAINID 또는 유효한 클레임이 없습니다.");

  private final HttpStatus status;
  private final String code;
  private final String detail;
}
