package com.woncoin.broker.blockchain.service;

import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.NOT_FOUND;

import com.woncoin.broker.blockchain.BlockchainAddress;
import com.woncoin.broker.blockchain.dto.ChainHistory.Detail;
import com.woncoin.broker.blockchain.dto.ChainHistory.Filter;
import com.woncoin.broker.blockchain.dto.ChainHistory.Match;
import com.woncoin.broker.blockchain.dto.ChainHistory.Page;
import com.woncoin.broker.blockchain.dto.TransactionAttempt;
import com.woncoin.broker.blockchain.repository.BlockchainQueryRepository;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.common.exception.BusinessException;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ChainHistoryService {
  private final BrokerStaffAccess staff;
  private final SepoliaRpc rpc;
  private final BlockchainQueryRepository repository;
  private final BlockchainQueryService queries;

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Page list(String actor, Filter filter) {
    staff.requireActiveStaff(actor);
    return repository.history(filter, rpc.chainId());
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Detail get(String actor, UUID id) {
    staff.requireActiveStaff(actor);
    var operation =
        repository
            .historyItem(id, rpc.chainId())
            .orElseThrow(() -> new BusinessException(NOT_FOUND));
    var details = queries.getOperation(id);
    return new Detail(
        operation,
        details.failureCode(),
        details.steps(),
        details.attempts().stream().map(this::forDisplay).toList());
  }

  public Match find(String actor, String txHash) {
    staff.requireActiveStaff(actor);
    var attempt = queries.getTransactionAttempt(txHash);
    return new Match(attempt.operationId(), attempt.attemptId());
  }

  private TransactionAttempt forDisplay(TransactionAttempt attempt) {
    return new TransactionAttempt(
        attempt.operationId(),
        attempt.attemptId(),
        attempt.stepId(),
        attempt.chainId(),
        attempt.nonce(),
        BlockchainAddress.checksum(attempt.signerAddress()),
        attempt.txHash(),
        attempt.submissionStatus(),
        attempt.submittedAt(),
        attempt.receiptStatus(),
        attempt.blockNumber(),
        attempt.blockHash(),
        attempt.failureCode());
  }
}
