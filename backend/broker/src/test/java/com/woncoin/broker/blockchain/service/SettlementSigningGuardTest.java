package com.woncoin.broker.blockchain.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

import com.woncoin.broker.blockchain.service.SettlementSigningGuard.Binding;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.CurrentState;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.Decision;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.Eligibility;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.ExpectedSettlement;
import com.woncoin.broker.blockchain.service.SettlementSubmission.PendingSettlement;
import com.woncoin.broker.blockchain.service.SettlementSubmission.ReadySender;
import java.math.BigInteger;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class SettlementSigningGuardTest {

  private final SettlementSigningGuard guard = new SettlementSigningGuard();
  private final Binding seller = new Binding(UUID.randomUUID(), "seller");
  private final Binding buyer = new Binding(UUID.randomUUID(), "buyer");
  private final BigInteger quantity = BigInteger.valueOf(3);
  private final ExpectedSettlement expected =
      new ExpectedSettlement("operator", "token", "settlement", seller, buyer, quantity);

  @Test
  void 서명_직전_상태가_유효하면_허용한다() {
    assertThat(guard.evaluate(expected, "operator", () -> state(seller, quantity)))
        .isEqualTo(Decision.ALLOW);
  }

  @Test
  void 주소가_같아도_매핑이_교체되면_보류한다() {
    var replacement = new Binding(UUID.randomUUID(), seller.address());

    assertThat(guard.evaluate(expected, "operator", () -> state(replacement, quantity)))
        .isEqualTo(Decision.BINDING_CHANGED);
  }

  @Test
  void 위임량이_부족해지면_보류한다() {
    assertThat(guard.evaluate(expected, "operator", () -> state(seller, BigInteger.ONE)))
        .isEqualTo(Decision.INSUFFICIENT_ALLOWANCE);
  }

  private CurrentState state(Binding currentSeller, BigInteger allowance) {
    return new CurrentState(
        "token",
        "settlement",
        new Eligibility(currentSeller, "block", true, false),
        new Eligibility(buyer, "block", true, false),
        true,
        allowance);
  }

  @Test
  void 전송_차례에_매핑이_바뀌면_서명과_전송을_호출하지_않는다() {
    var submission = new SettlementSubmission(guard);
    var pending = new PendingSettlement(UUID.randomUUID(), "work-key", expected);
    var sender = mock(ReadySender.class);
    var replacement = new Binding(UUID.randomUUID(), seller.address());

    var decision =
        submission.submitWhenReady(pending, "operator", () -> state(replacement, quantity), sender);

    assertThat(decision).isEqualTo(Decision.BINDING_CHANGED);
    verifyNoInteractions(sender);
  }

  @Test
  void 전송_차례에_검증을_통과하면_기존_작업을_보낸다() {
    var submission = new SettlementSubmission(guard);
    var pending = new PendingSettlement(UUID.randomUUID(), "work-key", expected);
    var sender = mock(ReadySender.class);

    var decision =
        submission.submitWhenReady(pending, "operator", () -> state(seller, quantity), sender);

    assertThat(decision).isEqualTo(Decision.ALLOW);
    verify(sender).signAndSubmit(pending, "operator");
  }
}
