package com.woncoin.broker.trading.service;

import com.woncoin.broker.blockchain.service.SettlementOperations.ReservedExecution;
import com.woncoin.broker.blockchain.service.SettlementReconciliation;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.ChainBalances;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.LedgerBalances;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.Outcome;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.Result;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.VerifiedTransfer;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.Binding;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.ExpectedSettlement;
import com.woncoin.broker.blockchain.service.TradeSnapshotChain.FinalizedBlock;
import com.woncoin.broker.trading.repository.TradeLedgerRepository;
import com.woncoin.broker.trading.repository.TradeLedgerRepository.Holder;
import java.math.BigInteger;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class TradeSettlementBasis {
  private final TradeLedgerRepository ledger;
  private final SettlementReconciliation reconciliation;

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Optional<Basis> read(
      ReservedExecution execution, ExpectedSettlement expected, FinalizedBlock block) {
    var wallets = new HashMap<UUID, String>();
    var quantities = new HashMap<UUID, BigInteger>();
    var addresses = new HashSet<String>();
    for (Holder holder :
        ledger.holders(
            execution.securityId(),
            execution.sellerAccountId(),
            execution.buyerAccountId(),
            block.timestamp().atOffset(ZoneOffset.UTC))) {
      if (holder.address() == null
          || !addresses.add(holder.address())
          || wallets.put(holder.accountId(), holder.address()) != null
          || !matchesParticipant(execution, expected, holder)) {
        return Optional.empty();
      }
      quantities.put(holder.accountId(), holder.quantity());
    }
    return Optional.of(
        new Basis(
            new LedgerBalances(block.hash(), ledger.version(execution.securityId()), quantities),
            Map.copyOf(wallets),
            ledger.cumulativeBurned(execution.securityId())));
  }

  @Transactional
  public Result capture(VerifiedTransfer transfer, ChainBalances chain, LedgerBalances basis) {
    if (ledger.lockVersion(transfer.securityId()) != basis.version()) {
      return new Result(Outcome.WAITING_FOR_LEDGER_VERSION, null);
    }
    return reconciliation.capturePending(transfer, chain, basis);
  }

  private boolean matchesParticipant(
      ReservedExecution execution, ExpectedSettlement expected, Holder holder) {
    if (holder.accountId().equals(execution.sellerAccountId())) {
      return same(expected.seller(), holder);
    }
    if (holder.accountId().equals(execution.buyerAccountId())) {
      return same(expected.buyer(), holder);
    }
    return true;
  }

  private boolean same(Binding expected, Holder holder) {
    return expected.id().equals(holder.bindingId())
        && expected.address().equalsIgnoreCase(holder.address());
  }

  public record Basis(LedgerBalances ledger, Map<UUID, String> wallets, BigInteger burned) {}
}
