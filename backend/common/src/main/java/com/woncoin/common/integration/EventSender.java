package com.woncoin.common.integration;

public interface EventSender {

  // 설정(토큰 등)이 잘못돼 보내 봐야 모두 실패하면 false다. 그때는 시도 횟수를 쓰지 않고 편지를 그대로 둔다.
  boolean ready();

  // 예외를 던지지 않고 결과로 돌려준다. 응답 원문이나 토큰을 errorCode에 넣지 않는다.
  DeliveryResult send(IntegrationEvent event);
}
