package com.woncoin.broker.blockchain.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.woncoin.broker.blockchain.dto.TransactionAttempt;
import com.woncoin.broker.blockchain.dto.TransactionAttempt.SubmissionStatus;
import com.woncoin.broker.blockchain.service.SettlementEvidenceVerifier.DecodedEvent;
import com.woncoin.broker.blockchain.service.SettlementEvidenceVerifier.EventType;
import com.woncoin.broker.blockchain.service.SettlementEvidenceVerifier.ExpectedSettlement;
import java.math.BigInteger;
import java.util.List;
import org.junit.jupiter.api.Test;

class SettlementEvidenceVerifierTest {

  private static final BigInteger QUANTITY = BigInteger.valueOf(3);
  private static final ExpectedSettlement EXPECTED =
      new ExpectedSettlement(
          "tx", "block", "settlement", "token", "key", "seller", "buyer", QUANTITY);
  private static final DecodedEvent SETTLED =
      new DecodedEvent(
          EventType.SETTLED, "tx", "block", "settlement", "key", "seller", "buyer", QUANTITY);

  private final SettlementEvidenceVerifier verifier = new SettlementEvidenceVerifier();

  @Test
  void 확정_영수증과_두_이벤트가_일치하면_인정한다() {
    assertThat(
            verifier.matches(
                EXPECTED,
                attempt(SubmissionStatus.FINALIZED, 1),
                List.of(SETTLED, transfer("block", QUANTITY))))
        .isTrue();
  }

  @Test
  void 미확정이거나_실패한_영수증은_거절한다() {
    var events = List.of(SETTLED, transfer("block", QUANTITY));

    assertThat(verifier.matches(EXPECTED, attempt(SubmissionStatus.MINED, 1), events)).isFalse();
    assertThat(verifier.matches(EXPECTED, attempt(SubmissionStatus.FINALIZED, 0), events))
        .isFalse();
  }

  @Test
  void 다른_블록이나_수량의_이전_이벤트는_거절한다() {
    var finalized = attempt(SubmissionStatus.FINALIZED, 1);

    assertThat(verifier.matches(EXPECTED, finalized, List.of(SETTLED, transfer("other", QUANTITY))))
        .isFalse();
    assertThat(
            verifier.matches(
                EXPECTED, finalized, List.of(SETTLED, transfer("block", BigInteger.ONE))))
        .isFalse();
  }

  private DecodedEvent transfer(String blockHash, BigInteger amount) {
    return new DecodedEvent(
        EventType.TRANSFER, "tx", blockHash, "token", null, "seller", "buyer", amount);
  }

  private TransactionAttempt attempt(SubmissionStatus status, int receiptStatus) {
    return new TransactionAttempt(
        null,
        null,
        null,
        "11155111",
        "1",
        "operator",
        "tx",
        status,
        null,
        receiptStatus,
        "1",
        "block",
        null);
  }
}
