package com.woncoin.broker.blockchain;

import com.woncoin.common.exception.ErrorCode;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;

@Getter
@RequiredArgsConstructor
public enum ChainRegistrationErrorCode implements ErrorCode {
  NOT_FOUND(HttpStatus.NOT_FOUND, "COMMON-004", "종목 또는 컨트랙트 등록 요청을 찾을 수 없습니다."),
  INVALID_SECURITY_STATE(HttpStatus.CONFLICT, "COMMON-005", "컨트랙트를 등록할 수 있는 종목 상태가 아닙니다."),
  NOT_CONFIGURED(HttpStatus.SERVICE_UNAVAILABLE, "COMMON-009", "Sepolia 배포 검증용 공개 주소가 설정되지 않았습니다."),
  ALREADY_REGISTERED(HttpStatus.CONFLICT, "TOKEN-001", "컨트랙트 등록 요청이 이미 존재합니다."),
  INVALID_CONTRACT(HttpStatus.UNPROCESSABLE_CONTENT, "TOKEN-002", "컨트랙트 배포 또는 설정 증빙이 일치하지 않습니다."),
  INVALID_ROLE(HttpStatus.UNPROCESSABLE_CONTENT, "TOKEN-003", "컨트랙트 역할이 승인된 공개 주소와 일치하지 않습니다.");

  private final HttpStatus status;
  private final String code;
  private final String detail;
}
