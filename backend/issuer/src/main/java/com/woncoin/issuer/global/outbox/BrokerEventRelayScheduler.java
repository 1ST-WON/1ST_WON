package com.woncoin.issuer.global.outbox;

import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

// 테스트는 이 주기 실행을 끄고 BrokerEventRelay를 직접 부른다.
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "issuer.outbox.relay.enabled", havingValue = "true")
@RequiredArgsConstructor
public class BrokerEventRelayScheduler {

  private final BrokerEventRelay relay;

  @Scheduled(fixedDelayString = "${issuer.outbox.relay.poll-delay}")
  public void run() {
    relay.deliver();
  }
}
