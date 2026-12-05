package com.woncoin.issuer.global.outbox;

import com.woncoin.common.logging.ExceptionTypes;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

// 테스트는 이 주기 실행을 끄고 BrokerEventRelay를 직접 부른다.
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "issuer.outbox.relay.enabled", havingValue = "true")
@RequiredArgsConstructor
@Slf4j
public class BrokerEventRelayScheduler {

  private final BrokerEventRelay relay;

  // 예외를 스케줄러 기본 처리기에 넘기면 메시지와 스택이 그대로 찍혀 여기서 타입과 위치만 남긴다.
  // 편지는 PENDING으로 남아 있어 다음 주기에 다시 보낸다.
  @Scheduled(fixedDelayString = "${issuer.outbox.relay.poll-delay}")
  public void run() {
    try {
      relay.deliver();
    } catch (RuntimeException e) {
      log.error("Broker 편지 전달 실행이 실패해 다음 주기에 다시 시도한다\n{}", ExceptionTypes.trace(e));
    }
  }
}
