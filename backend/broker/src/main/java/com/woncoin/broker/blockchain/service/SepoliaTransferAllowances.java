package com.woncoin.broker.blockchain.service;

import com.woncoin.broker.blockchain.service.TransferApprovalOperations.Allowances;
import com.woncoin.broker.blockchain.service.TransferApprovalOperations.ApprovalOrder;
import java.math.BigInteger;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
class SepoliaTransferAllowances implements Allowances {

  private final SepoliaRpc rpc;

  @Override
  public BigInteger read(ApprovalOrder order, String blockHash) {
    return rpc.allowance(
        order.chainId(),
        order.tokenAddress(),
        order.seller().address(),
        order.settlementAddress(),
        blockHash);
  }
}
