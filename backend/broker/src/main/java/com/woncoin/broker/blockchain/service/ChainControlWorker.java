package com.woncoin.broker.blockchain.service;

import com.woncoin.broker.blockchain.repository.ChainControlRepository;
import com.woncoin.common.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "blockchain.dispatch.enabled", havingValue = "true")
@Slf4j
class ChainControlWorker {

  private final ChainControlRepository repository;
  private final ChainControls controls;
  private final ControlReconciliation reconciliation;

  @Scheduled(fixedDelayString = "${blockchain.dispatch.poll-delay}")
  @SchedulerLock(name = "broker-chain-controls")
  public void poll() {
    for (var held : repository.heldForDispatch()) {
      try {
        if (held.action() == null) {
          controls.registerIdentity(held.security(), held.account(), held.verification());
        } else {
          controls.executeTradingControl(held.action());
        }
      } catch (BusinessException error) {
        log.debug(
            "Blockchain control remains on hold for security {} ({})",
            held.security(),
            error.getErrorCode().getCode());
      }
    }
    for (var operation : repository.finishedDispatches()) {
      try {
        reconciliation.settle(operation);
      } catch (BusinessException error) {
        log.warn(
            "Blockchain control reconciliation delayed for operation {} ({})",
            operation,
            error.getErrorCode().getCode());
      }
    }
  }
}
