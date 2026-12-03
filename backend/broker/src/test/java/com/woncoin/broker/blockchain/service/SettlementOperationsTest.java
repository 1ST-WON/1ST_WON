package com.woncoin.broker.blockchain.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;

import com.woncoin.broker.blockchain.dto.TransactionAttempt;
import com.woncoin.broker.blockchain.dto.TransactionAttempt.SubmissionStatus;
import com.woncoin.broker.blockchain.service.SettlementEvidenceVerifier.DecodedEvent;
import com.woncoin.broker.blockchain.service.SettlementEvidenceVerifier.EventType;
import com.woncoin.broker.blockchain.service.SettlementOperations.Operations;
import com.woncoin.broker.blockchain.service.SettlementOperations.Outcome;
import com.woncoin.broker.blockchain.service.SettlementOperations.ReservedExecution;
import com.woncoin.broker.blockchain.service.SettlementOperations.ReservedExecutions;
import com.woncoin.broker.blockchain.service.SettlementOperations.SettlementTargets;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.Binding;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.CurrentState;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.Decision;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.Eligibility;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.ExpectedSettlement;
import com.woncoin.broker.blockchain.service.SettlementSubmission.PendingSettlement;
import com.woncoin.broker.blockchain.service.SettlementSubmission.ReadySender;
import java.math.BigInteger;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class SettlementOperationsTest {

  private final ReservedExecutions executions = mock(ReservedExecutions.class);
  private final SettlementTargets targets = mock(SettlementTargets.class);
  private final Operations operations = mock(Operations.class);
  private final SettlementEvidenceVerifier verifier = mock(SettlementEvidenceVerifier.class);
  private final SettlementOperations settlements =
      new SettlementOperations(executions, targets, operations, verifier);
  private final PendingSettlement pending = new PendingSettlement(UUID.randomUUID(), "key", null);

  @Test
  void 신규_접수부터_같은_시도의_확정_증빙까지_검증한다() {
    // given
    var seller = new Binding(UUID.randomUUID(), "seller");
    var buyer = new Binding(UUID.randomUUID(), "buyer");
    var quantity = BigInteger.valueOf(3);
    var execution =
        new ReservedExecution(
            UUID.randomUUID(),
            "trade",
            UUID.randomUUID(),
            UUID.randomUUID(),
            UUID.randomUUID(),
            quantity);
    var target = new ExpectedSettlement("operator", "token", "settlement", seller, buyer, quantity);
    var registered = new PendingSettlement(UUID.randomUUID(), "key", target);
    var current =
        new CurrentState(
            "token",
            "settlement",
            new Eligibility(seller, "block", true, false),
            new Eligibility(buyer, "block", true, false),
            true,
            quantity);
    var attempt = mock(TransactionAttempt.class);
    var sender = mock(ReadySender.class);
    var submission = new SettlementSubmission(new SettlementSigningGuard());
    var flow =
        new SettlementOperations(executions, targets, operations, new SettlementEvidenceVerifier());
    given(operations.findByTradeId("trade")).willReturn(Optional.empty());
    given(executions.requireReserved("trade")).willReturn(execution);
    given(targets.resolve(execution)).willReturn(target);
    given(operations.registerOnce(execution, target)).willReturn(registered);
    given(operations.findSettlementAttempt(registered.operationId()))
        .willReturn(Optional.of(attempt));
    given(attempt.operationId()).willReturn(registered.operationId());
    given(attempt.submissionStatus()).willReturn(SubmissionStatus.UNKNOWN);
    given(attempt.signerAddress()).willReturn("operator");
    given(attempt.receiptStatus()).willReturn(1);
    given(attempt.txHash()).willReturn("hash");
    given(attempt.blockHash()).willReturn("block");
    given(operations.findDecodedEvents(attempt))
        .willReturn(
            List.of(
                new DecodedEvent(
                    EventType.SETTLED,
                    "hash",
                    "block",
                    "settlement",
                    "key",
                    "seller",
                    "buyer",
                    quantity),
                new DecodedEvent(
                    EventType.TRANSFER,
                    "hash",
                    "block",
                    "token",
                    null,
                    "seller",
                    "buyer",
                    quantity)));

    // when
    var accepted = flow.request("trade");
    var decision = submission.submitWhenReady(accepted, "operator", () -> current, sender);
    var unknown = flow.checkResult(accepted);
    given(operations.findByTradeId("trade")).willReturn(Optional.of(registered));
    var duplicate = flow.request("trade");
    given(attempt.submissionStatus()).willReturn(SubmissionStatus.FINALIZED);
    var confirmed = flow.checkResult(duplicate);

    // then
    assertThat(accepted).isSameAs(registered);
    assertThat(decision).isEqualTo(Decision.ALLOW);
    assertThat(unknown).isEqualTo(Outcome.CHECK_EXISTING_ATTEMPT);
    assertThat(duplicate).isSameAs(accepted);
    assertThat(confirmed).isEqualTo(Outcome.VERIFIED);
    verify(operations).registerOnce(execution, target);
    verify(sender).signAndSubmit(registered, "operator");
    verifyNoMoreInteractions(sender);
  }

  @Test
  void 신규_체결은_예약_정보와_이전_대상을_공통_등록에_넘긴다() {
    var execution =
        new ReservedExecution(
            UUID.randomUUID(),
            "trade",
            UUID.randomUUID(),
            UUID.randomUUID(),
            UUID.randomUUID(),
            BigInteger.ONE);
    var expected = mock(ExpectedSettlement.class);
    var registered = new PendingSettlement(UUID.randomUUID(), "key", expected);
    given(operations.findByTradeId("trade")).willReturn(Optional.empty());
    given(executions.requireReserved("trade")).willReturn(execution);
    given(targets.resolve(execution)).willReturn(expected);
    given(operations.registerOnce(execution, expected)).willReturn(registered);

    assertThat(settlements.request("trade")).isSameAs(registered);
  }

  @Test
  void 같은_체결은_주소를_다시_정하지_않고_기존_작업을_반환한다() {
    given(operations.findByTradeId("trade")).willReturn(Optional.of(pending));

    assertThat(settlements.request("trade")).isSameAs(pending);
    verifyNoInteractions(executions, targets);
  }

  @Test
  void 결과가_불명확하면_기존_시도_확인으로_분류한다() {
    var attempt = mock(TransactionAttempt.class);
    given(attempt.operationId()).willReturn(pending.operationId());
    given(attempt.submissionStatus()).willReturn(SubmissionStatus.UNKNOWN);
    given(operations.findSettlementAttempt(pending.operationId())).willReturn(Optional.of(attempt));

    assertThat(settlements.checkResult(pending)).isEqualTo(Outcome.CHECK_EXISTING_ATTEMPT);
    verifyNoInteractions(verifier);
  }
}
