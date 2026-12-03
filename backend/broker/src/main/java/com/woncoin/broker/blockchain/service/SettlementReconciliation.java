package com.woncoin.broker.blockchain.service;

import com.woncoin.broker.blockchain.repository.SettlementSnapshotRepository;
import java.math.BigInteger;
import java.util.HashSet;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class SettlementReconciliation {

  private final SettlementSnapshotRepository snapshots;

  @Transactional
  public Result capture(VerifiedTransfer transfer, ChainBalances chain, LedgerBalances ledger) {
    return capture(transfer, chain, ledger, transfer.ledgerApplyFailed());
  }

  @Transactional
  public Result capturePending(
      VerifiedTransfer transfer, ChainBalances chain, LedgerBalances ledger) {
    return capture(transfer, chain, ledger, true);
  }

  private Result capture(
      VerifiedTransfer transfer, ChainBalances chain, LedgerBalances ledger, boolean pending) {
    if (ledger == null
        || !transfer.blockHash().equals(chain.blockHash())
        || !chain.blockHash().equals(ledger.blockHash())) {
      return new Result(Outcome.WAITING_FOR_LEDGER_VERSION, null);
    }

    var accounts = new HashSet<>(chain.quantities().keySet());
    accounts.addAll(ledger.quantities().keySet());
    accounts.add(transfer.sellerAccountId());
    accounts.add(transfer.buyerAccountId());
    var balances =
        accounts.stream()
            .sorted()
            .map(account -> balance(account, transfer, chain, ledger, pending))
            .toList();
    var outcome = Outcome.MATCHED;
    if (balances.stream().anyMatch(balance -> !balance.explained())
        || (pending
            && !chain.quantities().values().stream()
                .reduce(BigInteger.ZERO, BigInteger::add)
                .equals(chain.totalSupply()))) {
      outcome = Outcome.INVESTIGATE;
    } else if (transfer.ledgerApplyFailed()) {
      outcome = Outcome.RETRY_LEDGER_ONLY;
    } else if (pending) {
      outcome = Outcome.READY_TO_APPLY;
    }

    UUID snapshotId = snapshots.save(transfer, chain, ledger.version(), balances, outcome);
    return new Result(outcome, snapshotId);
  }

  private Balance balance(
      UUID account,
      VerifiedTransfer transfer,
      ChainBalances chain,
      LedgerBalances ledger,
      boolean pendingTransfer) {
    BigInteger onChain = chain.quantities().getOrDefault(account, BigInteger.ZERO);
    BigInteger inLedger = ledger.quantities().getOrDefault(account, BigInteger.ZERO);
    BigInteger pending = BigInteger.ZERO;
    if (pendingTransfer) {
      if (account.equals(transfer.sellerAccountId())) {
        pending = transfer.quantity().negate();
      } else if (account.equals(transfer.buyerAccountId())) {
        pending = transfer.quantity();
      }
    }
    return new Balance(account, onChain, inLedger, pending);
  }

  public enum Outcome {
    WAITING_FOR_LEDGER_VERSION,
    MATCHED,
    READY_TO_APPLY,
    RETRY_LEDGER_ONLY,
    INVESTIGATE
  }

  public record VerifiedTransfer(
      UUID operationId,
      UUID securityId,
      String blockHash,
      UUID sellerAccountId,
      UUID buyerAccountId,
      BigInteger quantity,
      boolean ledgerApplyFailed) {}

  public record ChainBalances(
      String blockHash,
      long blockNumber,
      BigInteger totalSupply,
      BigInteger cumulativeBurned,
      Map<UUID, BigInteger> quantities) {}

  public record LedgerBalances(String blockHash, long version, Map<UUID, BigInteger> quantities) {}

  public record Result(Outcome outcome, UUID snapshotId) {}

  public record Balance(
      UUID accountId,
      BigInteger chainQuantity,
      BigInteger ledgerQuantity,
      BigInteger pendingDelta) {

    public boolean explained() {
      return chainQuantity.subtract(ledgerQuantity).equals(pendingDelta);
    }
  }
}
