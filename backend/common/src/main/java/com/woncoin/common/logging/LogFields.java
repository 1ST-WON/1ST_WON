package com.woncoin.common.logging;

// 세 서버의 로그를 같은 이름으로 검색하려고 MDC 키를 한 곳에 둔다. 이름을 바꾸면 infra/OPERATIONS.md도 함께 고친다.
public final class LogFields {

  public static final String REQUEST_ID = "requestId";
  public static final String EVENT_ID = "eventId";
  public static final String OPERATION_ID = "operationId";
  public static final String ATTEMPT_ID = "attemptId";
  public static final String TX_HASH = "txHash";
  public static final String NONCE = "nonce";
  public static final String SECURITY_ID = "securityId";

  private LogFields() {}
}
