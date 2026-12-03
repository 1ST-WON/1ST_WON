package com.woncoin.broker.blockchain.service;

import com.woncoin.broker.blockchain.dto.DispatchRequest;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Call;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Phase;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Role;
import com.woncoin.broker.blockchain.dto.TransactionAttempt;
import com.woncoin.broker.blockchain.repository.DispatchRepository;
import com.woncoin.broker.blockchain.service.SettlementEvidenceVerifier.DecodedEvent;
import com.woncoin.broker.blockchain.service.SettlementEvidenceVerifier.EventType;
import com.woncoin.broker.blockchain.service.SettlementOperations.Operations;
import com.woncoin.broker.blockchain.service.SettlementOperations.ReservedExecution;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.ExpectedSettlement;
import com.woncoin.broker.blockchain.service.SettlementSubmission.PendingSettlement;
import com.woncoin.broker.blockchain.service.TransferApprovalOperations.ApprovalOrder;
import com.woncoin.broker.blockchain.service.TransferApprovalOperations.Approvals;
import java.math.BigInteger;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.web3j.abi.FunctionEncoder;
import org.web3j.abi.datatypes.Address;
import org.web3j.abi.datatypes.Function;
import org.web3j.abi.datatypes.generated.Bytes32;
import org.web3j.abi.datatypes.generated.Uint256;
import org.web3j.crypto.Hash;
import org.web3j.utils.Numeric;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Component
@RequiredArgsConstructor
public class TradeDispatchAdapter implements Operations, Approvals {

  private static final String TRANSFER = "EXECUTION";
  private static final String APPROVAL = "SELL_ORDER_APPROVAL";
  private static final String SETTLED_TOPIC =
      Hash.sha3String("TradeSettled(bytes32,address,address,uint256)");
  private static final String TRANSFER_TOPIC = Hash.sha3String("Transfer(address,address,uint256)");

  private final BlockchainDispatchService dispatch;
  private final BlockchainQueryService queries;
  private final DispatchRepository repository;
  private final SepoliaRpc rpc;
  private final ObjectMapper mapper;

  @Override
  public Optional<PendingSettlement> findByTradeId(String tradeId) {
    return repository
        .findExecutionDispatch(tradeId, TRANSFER)
        .map(stored -> {
          var request = mapper.readValue(stored.payload(), DispatchRequest.class);
          return new PendingSettlement(
              stored.operationId(), request.workKey(), request.calls().getFirst().settlement());
        });
  }

  @Override
  public PendingSettlement registerOnce(ReservedExecution execution, ExpectedSettlement expected) {
    if (!execution.quantity().equals(expected.quantity())) {
      throw new IllegalArgumentException("Settlement quantity mismatch");
    }
    String workKey = Hash.sha3String(TRANSFER + ":" + execution.executionId());
    var call =
        new Call(
            Phase.TRANSFER,
            Role.OPERATOR,
            null,
            expected.settlementAddress(),
            settleData(workKey, expected),
            expected);
    UUID operation =
        dispatch.submit(
            new DispatchRequest(
                execution.securityId(), TRANSFER, execution.executionId(), workKey, List.of(call)));
    return new PendingSettlement(operation, workKey, expected);
  }

  @Override
  public UUID requestSellerApproval(ApprovalOrder order, BigInteger quantity) {
    if (order.chainId() != rpc.chainId()) {
      throw new com.woncoin.common.exception.BusinessException(
          com.woncoin.broker.blockchain.BlockchainQueryErrorCode.CHAIN_MISMATCH);
    }
    String data =
        FunctionEncoder.encode(
            new Function(
                "approve",
                List.of(new Address(order.settlementAddress()), new Uint256(quantity)),
                List.of()));
    var call =
        new Call(
            Phase.APPROVE_ALLOWANCE,
            Role.INVESTOR,
            order.seller().id(),
            order.tokenAddress(),
            data);
    return dispatch.submit(
        new DispatchRequest(
            order.securityId(),
            APPROVAL,
            order.sellOrderId(),
            Hash.sha3String(APPROVAL + ":" + order.sellOrderId()),
            List.of(call)));
  }

  @Override
  public Optional<TransactionAttempt> findAttempt(UUID operationId) {
    return queries.getOperation(operationId).attempts().stream().reduce((previous, next) -> next);
  }

  @Override
  public Optional<TransactionAttempt> findSettlementAttempt(UUID operationId) {
    return findAttempt(operationId);
  }

  @Override
  public List<DecodedEvent> findDecodedEvents(TransactionAttempt attempt) {
    JsonNode receipt = rpc.rpc("eth_getTransactionReceipt", attempt.txHash());
    if (!attempt.txHash().equalsIgnoreCase(receipt.path("transactionHash").stringValue(""))
        || !attempt.blockHash().equalsIgnoreCase(receipt.path("blockHash").stringValue(""))
        || !"0x1".equals(receipt.path("status").stringValue(""))
        || !rpc.finalizedBlockNumber(attempt.blockHash())
            .equals(rpc.quantity(receipt.path("blockNumber")))) {
      return List.of();
    }
    var events = new ArrayList<DecodedEvent>();
    for (JsonNode log : receipt.path("logs")) {
      JsonNode topics = log.path("topics");
      String signature = topics.path(0).stringValue("");
      boolean settled = SETTLED_TOPIC.equalsIgnoreCase(signature);
      if (!settled && !TRANSFER_TOPIC.equalsIgnoreCase(signature)) {
        continue;
      }
      int offset = settled ? 2 : 1;
      String from = topics.path(offset).stringValue("");
      String to = topics.path(offset + 1).stringValue("");
      String quantity = log.path("data").stringValue("");
      String index = log.path("logIndex").stringValue("");
      if (topics.size() != offset + 2
          || !from.matches("0x0{24}[0-9a-fA-F]{40}")
          || !to.matches("0x0{24}[0-9a-fA-F]{40}")
          || !quantity.matches("0x[0-9a-fA-F]{64}")
          || !index.matches("0x[0-9a-fA-F]{1,8}")
          || Numeric.toBigInt(index).bitLength() > 31) {
        continue;
      }
      events.add(
          new DecodedEvent(
              settled ? EventType.SETTLED : EventType.TRANSFER,
              log.path("transactionHash").stringValue(""),
              log.path("blockHash").stringValue(""),
              log.path("address").stringValue(""),
              settled ? topics.path(1).stringValue("") : null,
              "0x" + from.substring(26),
              "0x" + to.substring(26),
              Numeric.toBigInt(quantity),
              Numeric.toBigInt(index).intValueExact()));
    }
    return events;
  }

  static String settleData(String workKey, ExpectedSettlement expected) {
    return FunctionEncoder.encode(
            new Function(
                "settle",
                List.of(
                    new Bytes32(Numeric.hexStringToByteArray(workKey)),
                    new Address(expected.seller().address()),
                    new Address(expected.buyer().address()),
                    new Uint256(expected.quantity())),
                List.of()))
        .toLowerCase(Locale.ROOT);
  }
}
