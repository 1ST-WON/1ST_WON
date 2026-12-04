package com.woncoin.issuer.global.outbox;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

// 전달기가 꺼져 있으면 편지가 PENDING으로 쌓이기만 하므로 시작할 때 한 번 알린다.
@Slf4j
@Component
public class BrokerEventRelayStatus {

  public BrokerEventRelayStatus(@Value("${issuer.outbox.relay.enabled:false}") String enabled) {
    if (!"true".equalsIgnoreCase(enabled)) {
      log.info("Broker 편지 전달기가 꺼져 있다(ISSUER_OUTBOX_RELAY_ENABLED=true일 때만 보낸다).");
    }
  }
}
