package com.woncoin.broker.blockchain.service;

import com.woncoin.broker.blockchain.dto.TransactionAttempt;
import com.woncoin.broker.blockchain.dto.TransactionAttempt.SubmissionStatus;
import java.math.BigInteger;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class SettlementEvidenceVerifier {

  public boolean matches(
      ExpectedSettlement expected, TransactionAttempt attempt, List<DecodedEvent> events) {
    if (attempt.submissionStatus() != SubmissionStatus.FINALIZED
        || !Integer.valueOf(1).equals(attempt.receiptStatus())
        || !same(expected.txHash(), attempt.txHash())
        || !same(expected.blockHash(), attempt.blockHash())) {
      return false;
    }
    List<DecodedEvent> receiptEvents =
        events.stream()
            .filter(event -> same(expected.txHash(), event.txHash()))
            .filter(event -> same(expected.blockHash(), event.blockHash()))
            .toList();

    return matchesEvent(receiptEvents, expected, expected.settlementAddress(), EventType.SETTLED)
        && matchesEvent(receiptEvents, expected, expected.tokenAddress(), EventType.TRANSFER);
  }

  private boolean matchesEvent(
      List<DecodedEvent> events, ExpectedSettlement expected, String emitter, EventType type) {
    List<DecodedEvent> candidates =
        events.stream()
            .filter(event -> event.type() == type && same(emitter, event.emitterAddress()))
            .toList();
    if (candidates.size() != 1) {
      return false;
    }
    DecodedEvent event = candidates.getFirst();
    return same(expected.sellerAddress(), event.from())
        && same(expected.buyerAddress(), event.to())
        && expected.quantity().equals(event.quantity())
        && (type == EventType.TRANSFER || same(expected.workKey(), event.workKey()));
  }

  private boolean same(String expected, String actual) {
    return expected != null && expected.equalsIgnoreCase(actual);
  }

  public enum EventType {
    SETTLED,
    TRANSFER
  }

  public record ExpectedSettlement(
      String txHash,
      String blockHash,
      String settlementAddress,
      String tokenAddress,
      String workKey,
      String sellerAddress,
      String buyerAddress,
      BigInteger quantity) {}

  public record DecodedEvent(
      EventType type,
      String txHash,
      String blockHash,
      String emitterAddress,
      String workKey,
      String from,
      String to,
      BigInteger quantity,
      int logIndex) {
    public DecodedEvent(
        EventType type,
        String txHash,
        String blockHash,
        String emitterAddress,
        String workKey,
        String from,
        String to,
        BigInteger quantity) {
      this(type, txHash, blockHash, emitterAddress, workKey, from, to, quantity, -1);
    }
  }
}
