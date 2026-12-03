package com.woncoin.broker.trading.service;

import com.woncoin.broker.blockchain.service.SettlementOperations;
import com.woncoin.broker.blockchain.service.SettlementOperations.ConfirmedTransfer;
import com.woncoin.broker.trading.repository.ReconciliationRepository;
import com.woncoin.broker.trading.repository.ReconciliationRepository.Job;
import com.woncoin.common.exception.BusinessException;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.dao.DataAccessException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "blockchain.dispatch.enabled", havingValue = "true")
@Slf4j
public class TradeLedgerRetryWorker {
  private final SettlementOperations settlements;
  private final ReconciliationRepository repository;
  private final TradeReconciliationService reconciliation;

  @Scheduled(fixedDelayString = "${blockchain.dispatch.poll-delay}")
  @SchedulerLock(name = "broker-trade-ledger-retry")
  public void poll() {
    for (Job job : repository.pending()) {
      process(job);
    }
  }

  private void process(Job job) {
    Optional<ConfirmedTransfer> evidence;
    try {
      evidence = settlements.confirmedTransfer(job.tradeId());
    } catch (BusinessException | DataAccessException failure) {
      log.warn("Ledger retry evidence lookup delayed for case {}", job.caseId());
      return;
    }
    if (evidence.isEmpty()) {
      reconciliation.hold(job);
      return;
    }
    try {
      reconciliation.apply(job, evidence.get());
    } catch (BusinessException | DataAccessException failure) {
      log.warn("Ledger retry held for case {}", job.caseId());
      reconciliation.hold(job);
    }
  }
}
