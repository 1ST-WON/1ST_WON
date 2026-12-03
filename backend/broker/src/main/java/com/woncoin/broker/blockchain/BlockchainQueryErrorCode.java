package com.woncoin.broker.blockchain;

import com.woncoin.common.exception.ErrorCode;
import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;

@Getter
@RequiredArgsConstructor
public enum BlockchainQueryErrorCode implements ErrorCode {
  NOT_FOUND(HttpStatus.NOT_FOUND, "COMMON-004", "조회 대상이 없습니다."),
  SNAPSHOT_CONFLICT(HttpStatus.CONFLICT, "COMMON-005", "동일 장부 버전의 스냅샷을 하나로 결정할 수 없습니다."),
  BLOCK_NOT_FINALIZED(HttpStatus.UNPROCESSABLE_ENTITY, "COMMON-007", "정규 체인의 확정 블록을 지정하세요."),
  RPC_UNAVAILABLE(HttpStatus.SERVICE_UNAVAILABLE, "BC-001", "블록체인 네트워크 조회에 실패했습니다."),
  CHAIN_MISMATCH(HttpStatus.SERVICE_UNAVAILABLE, "BC-002", "Sepolia 체인 ID가 일치하지 않습니다."),
  OPERATOR_UNCONFIGURED(HttpStatus.SERVICE_UNAVAILABLE, "COMMON-009", "운영 계정 주소가 설정되지 않았습니다."),
  TRADE_LOOKUP_UNAVAILABLE(HttpStatus.SERVICE_UNAVAILABLE, "COMMON-009", "거래 검증 조회를 사용할 수 없습니다.");

  private final HttpStatus status;
  private final String code;
  private final String detail;
}
