package com.woncoin.issuer.global.outbox;

import com.woncoin.common.integration.OutboxRelay;
import lombok.RequiredArgsConstructor;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.stereotype.Component;

// 서버가 여러 대여도 한 곳에서만 보낸다. 잠금을 못 잡은 실행은 아무것도 하지 않고 끝난다.
@Component
@RequiredArgsConstructor
public class BrokerEventRelay {

  private final OutboxRelay brokerOutboxRelay;

  @SchedulerLock(name = "issuer-outbox-relay")
  public void deliver() {
    brokerOutboxRelay.deliverDue();
  }
}
