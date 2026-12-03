package com.woncoin.broker.blockchain.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

import com.woncoin.broker.blockchain.repository.SettlementSnapshotRepository;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.ChainBalances;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.LedgerBalances;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.Outcome;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.VerifiedTransfer;
import java.math.BigInteger;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class SettlementReconciliationTest {

  private final UUID seller = UUID.randomUUID();
  private final UUID buyer = UUID.randomUUID();
  private final VerifiedTransfer transfer =
      new VerifiedTransfer(
          UUID.randomUUID(), UUID.randomUUID(), "block", seller, buyer, BigInteger.ONE, true);
  private final ChainBalances chain =
      new ChainBalances(
          "block", 100, BigInteger.ONE, BigInteger.ZERO, Map.of(buyer, BigInteger.ONE));
  private final SettlementSnapshotRepository snapshots = mock(SettlementSnapshotRepository.class);
  private final SettlementReconciliation service = new SettlementReconciliation(snapshots);

  @Test
  void 대응_장부가_없으면_스냅샷을_저장하지_않는다() {
    assertThat(service.capture(transfer, chain, null).outcome())
        .isEqualTo(Outcome.WAITING_FOR_LEDGER_VERSION);
    verifyNoInteractions(snapshots);
  }

  @Test
  void 양쪽_차이가_미반영_이전과_일치하면_장부_복구로_분류한다() {
    var ledger = new LedgerBalances("block", 7, Map.of(seller, BigInteger.ONE));

    assertThat(service.capture(transfer, chain, ledger).outcome())
        .isEqualTo(Outcome.RETRY_LEDGER_ONLY);
    verify(snapshots)
        .save(eq(transfer), eq(chain), eq(7L), anyList(), eq(Outcome.RETRY_LEDGER_ONLY));
  }

  @Test
  void 기존_이전으로_설명할_수_없는_차이는_조사한다() {
    var ledger = new LedgerBalances("block", 7, Map.of(buyer, BigInteger.ONE));

    assertThat(service.capture(transfer, chain, ledger).outcome()).isEqualTo(Outcome.INVESTIGATE);
  }
}
