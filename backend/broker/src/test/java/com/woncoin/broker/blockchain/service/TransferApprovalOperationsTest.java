package com.woncoin.broker.blockchain.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

import com.woncoin.broker.blockchain.service.SettlementSigningGuard.Binding;
import com.woncoin.broker.blockchain.service.TransferApprovalOperations.Allowances;
import com.woncoin.broker.blockchain.service.TransferApprovalOperations.ApprovalOrder;
import com.woncoin.broker.blockchain.service.TransferApprovalOperations.Approvals;
import com.woncoin.broker.blockchain.service.TransferApprovalOperations.Outcome;
import java.math.BigInteger;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class TransferApprovalOperationsTest {

  private final BigInteger quantity = BigInteger.valueOf(3);
  private final ApprovalOrder order =
      new ApprovalOrder(
          UUID.randomUUID(),
          UUID.randomUUID(),
          11_155_111,
          new Binding(UUID.randomUUID(), "seller"),
          "token",
          "settlement",
          quantity);
  private final Allowances allowances = mock(Allowances.class);
  private final Approvals approvals = mock(Approvals.class);
  private final TransferApprovalOperations service =
      new TransferApprovalOperations(id -> order, allowances, approvals);

  @Test
  void 예약을_초과하면_위임을_요청하지_않는다() {
    assertThat(service.request(order.sellOrderId(), quantity.add(BigInteger.ONE)).outcome())
        .isEqualTo(Outcome.INVALID_QUANTITY);
    verifyNoInteractions(allowances, approvals);
  }

  @Test
  void 한도가_충분하면_전송을_생략한다() {
    given(allowances.read(order, null)).willReturn(quantity);

    assertThat(service.request(order.sellOrderId(), quantity).outcome())
        .isEqualTo(Outcome.ALREADY_SUFFICIENT);
    verifyNoInteractions(approvals);
  }

  @Test
  void 한도가_부족하면_차액이_아닌_필요한_한도로_승인을_요청한다() {
    var operationId = UUID.randomUUID();
    given(allowances.read(order, null)).willReturn(BigInteger.ONE);
    given(approvals.requestSellerApproval(order, quantity)).willReturn(operationId);

    var result = service.request(order.sellOrderId(), quantity);

    assertThat(result.outcome()).isEqualTo(Outcome.PENDING);
    assertThat(result.operationId()).isEqualTo(operationId);
  }
}
