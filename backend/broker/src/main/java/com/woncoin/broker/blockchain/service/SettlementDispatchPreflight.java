package com.woncoin.broker.blockchain.service;

import com.woncoin.broker.blockchain.dto.DispatchRequest;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Phase;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.CurrentState;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.Decision;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.ExpectedSettlement;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class SettlementDispatchPreflight {
  private final SettlementSigningGuard guard;
  private final ObjectProvider<CurrentSettlementState> states;

  Decision evaluate(DispatchRequest request, DispatchRequest.Call call, String sender) {
    if (call.phase() != Phase.TRANSFER) {
      return Decision.ALLOW;
    }
    if (call.settlement() == null
        || !call.target().equals(call.settlement().settlementAddress())
        || !call.data()
            .equals(TradeDispatchAdapter.settleData(request.workKey(), call.settlement()))) {
      throw new IllegalArgumentException("Invalid settlement context");
    }
    var state = states.getIfAvailable();
    if (state == null) {
      throw new IllegalStateException("Settlement state unavailable");
    }
    return guard.evaluate(
        call.settlement(),
        sender,
        () -> state.reload(request.businessId(), request.securityId(), call.settlement()));
  }

  public interface CurrentSettlementState {
    CurrentState reload(UUID executionId, UUID securityId, ExpectedSettlement expected);
  }
}
