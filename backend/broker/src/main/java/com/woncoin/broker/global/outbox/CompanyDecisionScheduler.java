package com.woncoin.broker.global.outbox;

import com.woncoin.common.integration.OutboxRelay;
import lombok.RequiredArgsConstructor;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "BROKER_OUTBOX_RELAY_ENABLED", havingValue = "true")
@RequiredArgsConstructor
public class CompanyDecisionScheduler {
  private final OutboxRelay relay;

  @Scheduled(fixedDelay = 5000)
  @SchedulerLock(name = "broker-company-decision-relay", lockAtMostFor = "PT5M")
  public void deliver() {
    relay.deliverDue();
  }
}
