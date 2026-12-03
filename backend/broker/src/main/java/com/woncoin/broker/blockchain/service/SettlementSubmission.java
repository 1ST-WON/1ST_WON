package com.woncoin.broker.blockchain.service;

import com.woncoin.broker.blockchain.service.SettlementSigningGuard.CurrentState;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.Decision;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.ExpectedSettlement;
import java.util.UUID;
import java.util.function.Supplier;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class SettlementSubmission {

  private final SettlementSigningGuard guard;

  public Decision submitWhenReady(
      PendingSettlement pending,
      String signerAddress,
      Supplier<CurrentState> reload,
      ReadySender sender) {
    Decision decision = guard.evaluate(pending.expected(), signerAddress, reload);
    if (decision == Decision.ALLOW) {
      sender.signAndSubmit(pending, signerAddress);
    }
    return decision;
  }

  public record PendingSettlement(UUID operationId, String workKey, ExpectedSettlement expected) {}

  @FunctionalInterface
  public interface ReadySender {
    void signAndSubmit(PendingSettlement pending, String signerAddress);
  }
}
