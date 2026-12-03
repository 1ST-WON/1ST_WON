package com.woncoin.broker.blockchain.service;

import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.BLOCK_NOT_FINALIZED;
import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.CHAIN_MISMATCH;
import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.RPC_UNAVAILABLE;
import static com.woncoin.broker.blockchain.ChainRegistrationErrorCode.INVALID_CONTRACT;
import static com.woncoin.broker.blockchain.ChainRegistrationErrorCode.INVALID_ROLE;
import static com.woncoin.broker.blockchain.ChainRegistrationErrorCode.NOT_CONFIGURED;

import com.woncoin.broker.blockchain.dto.ChainRegistration.Evidence;
import com.woncoin.broker.blockchain.repository.ChainRegistrationRepository;
import com.woncoin.common.exception.BusinessException;
import lombok.RequiredArgsConstructor;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ChainRegistrationWorker {

  private final ChainRegistrationRepository repository;
  private final ChainRegistrationVerifier verifier;

  @Scheduled(fixedDelayString = "${BLOCKCHAIN_REGISTRATION_POLL_INTERVAL_MS:15000}")
  @SchedulerLock(name = "broker-chain-registration")
  @Transactional
  public void processNext() {
    if (!verifier.configured()) {
      return;
    }
    var request = repository.claimNext();
    if (request.isEmpty()) {
      return;
    }
    var work = request.get();
    Evidence evidence;
    try {
      evidence = verifier.verify(work);
    } catch (BusinessException exception) {
      var error = exception.getErrorCode();
      if (error == BLOCK_NOT_FINALIZED) {
        repository.updateWork(work, "WAITING_FINALITY", "WAITING_FINALITY", null);
      } else if (error == RPC_UNAVAILABLE || error == CHAIN_MISMATCH || error == NOT_CONFIGURED) {
        repository.updateWork(work, "ON_HOLD", "ON_HOLD", error.getCode());
      } else if (error == INVALID_CONTRACT || error == INVALID_ROLE) {
        repository.updateWork(work, "FAILED", "FAILED", error.getCode());
      } else {
        throw exception;
      }
      return;
    }
    repository.recordVerified(work, evidence);
  }
}
