package com.woncoin.broker.blockchain.service;

import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.NOT_FOUND;
import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.SNAPSHOT_CONFLICT;
import static com.woncoin.common.exception.CommonErrorCode.INVALID_INPUT;

import com.woncoin.broker.blockchain.dto.LedgerSnapshot;
import com.woncoin.broker.blockchain.dto.LedgerSnapshot.Balance;
import com.woncoin.broker.blockchain.dto.NetworkStatus;
import com.woncoin.broker.blockchain.dto.OperationStatus;
import com.woncoin.broker.blockchain.dto.OperationStatus.ChainStatus;
import com.woncoin.broker.blockchain.dto.TransactionAttempt;
import com.woncoin.broker.blockchain.repository.BlockchainQueryRepository;
import com.woncoin.broker.blockchain.repository.BlockchainQueryRepository.SnapshotHeader;
import com.woncoin.common.exception.BusinessException;
import java.math.BigInteger;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class BlockchainQueryService {

  private final SepoliaRpc rpc;
  private final BlockchainQueryRepository repository;

  public NetworkStatus getNetworkStatus() {
    return rpc.networkStatus();
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public OperationStatus getOperation(UUID operationId) {
    requireId(operationId);
    var operation =
        repository
            .findOperation(operationId, rpc.chainId())
            .orElseThrow(() -> new BusinessException(NOT_FOUND));
    var steps = repository.findSteps(operationId);
    var attempts = repository.findAttempts(operationId);
    TransactionAttempt latest = attempts.isEmpty() ? null : attempts.getLast();
    String failureCode = operation.failureCode();
    if (failureCode == null && latest != null) {
      failureCode = latest.failureCode();
    }
    return new OperationStatus(
        operationId,
        operation.phase(),
        chainStatus(latest),
        List.copyOf(steps),
        List.copyOf(attempts),
        List.copyOf(repository.findEvidence(operationId)),
        failureCode);
  }

  @Transactional(readOnly = true)
  public TransactionAttempt getTransactionAttempt(String txHash) {
    return repository
        .findAttempt(rpc.chainId(), normalizedHash(txHash))
        .orElseThrow(() -> new BusinessException(NOT_FOUND));
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public LedgerSnapshot getLedgerSnapshot(UUID securityId, String blockHash, UUID accountId) {
    requireId(securityId);
    String hash = normalizedHash(blockHash);
    BigInteger blockNumber = rpc.finalizedBlockNumber(hash);
    if (blockNumber.bitLength() > Long.SIZE - 1) {
      throw new BusinessException(NOT_FOUND);
    }
    var snapshots = repository.findSnapshotHeaders(securityId, hash, blockNumber.longValueExact());
    if (snapshots.isEmpty()) {
      throw new BusinessException(NOT_FOUND);
    }
    SnapshotHeader snapshot = snapshots.getFirst();
    if (snapshots.size() > 1 && snapshots.get(1).ledgerVersion() == snapshot.ledgerVersion()) {
      throw new BusinessException(SNAPSHOT_CONFLICT);
    }
    List<Balance> balances = repository.findBalances(snapshot.id(), accountId);
    if (accountId != null && balances.isEmpty()) {
      throw new BusinessException(NOT_FOUND);
    }
    BigInteger delta =
        balances.stream()
            .map(Balance::pendingDbDelta)
            .map(BigInteger::new)
            .reduce(BigInteger.ZERO, BigInteger::add);
    return new LedgerSnapshot(
        hash,
        List.copyOf(balances),
        snapshot.totalSupply(),
        snapshot.cumulativeBurned(),
        delta.toString());
  }

  private ChainStatus chainStatus(TransactionAttempt attempt) {
    if (attempt == null) {
      return ChainStatus.PENDING;
    }
    if (Integer.valueOf(0).equals(attempt.receiptStatus())) {
      return ChainStatus.REVERTED;
    }
    return switch (attempt.submissionStatus()) {
      case CREATED, SIGNED, REJECTED -> ChainStatus.PENDING;
      case SUBMITTED -> ChainStatus.SUBMITTED;
      case MINED -> ChainStatus.MINED;
      case FINALIZED -> ChainStatus.FINALIZED;
      case REVERTED -> ChainStatus.REVERTED;
      case UNKNOWN, REPLACED -> ChainStatus.UNKNOWN;
    };
  }

  private void requireId(UUID id) {
    if (id == null) {
      throw new BusinessException(INVALID_INPUT);
    }
  }

  private String normalizedHash(String hash) {
    if (hash == null || !hash.matches("0x[0-9a-fA-F]{64}")) {
      throw new BusinessException(INVALID_INPUT);
    }
    return hash.toLowerCase(Locale.ROOT);
  }
}
