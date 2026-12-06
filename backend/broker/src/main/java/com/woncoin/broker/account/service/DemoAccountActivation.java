package com.woncoin.broker.account.service;

import com.woncoin.broker.account.repository.InvestorReadinessRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Component
@Profile("(local | demo) & !prod & !production")
@ConditionalOnProperty(name = "BROKER_DEMO_ACCOUNT_ACTIVATION_ENABLED", havingValue = "true")
@RequiredArgsConstructor
@Slf4j
public class DemoAccountActivation {

  private static final Duration ACTIVATION_DELAY = Duration.ofSeconds(5);

  private final InvestorReadinessRepository repository;
  private final Clock clock;

  @Transactional(propagation = Propagation.MANDATORY)
  public void schedule(UUID accountId, Instant requestedAt) {
    repository.scheduleDemoActivation(accountId, requestedAt.plus(ACTIVATION_DELAY));
  }

  @Scheduled(fixedDelayString = "${BROKER_DEMO_ACCOUNT_ACTIVATION_POLL_MS:250}")
  @SchedulerLock(name = "broker-demo-account-activation", lockAtMostFor = "PT30S")
  @Transactional
  public void activateDue() {
    int activated = repository.activateDueDemoAccounts(clock.instant());
    if (activated > 0) log.info("시연용 증권계좌 자동 활성화 건수={}", activated);
  }
}
