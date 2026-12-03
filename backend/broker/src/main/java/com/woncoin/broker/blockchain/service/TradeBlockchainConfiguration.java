package com.woncoin.broker.blockchain.service;

import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.TRADE_LOOKUP_UNAVAILABLE;

import com.woncoin.broker.blockchain.service.SettlementOperations.ReservedExecutions;
import com.woncoin.broker.blockchain.service.SettlementOperations.SettlementTargets;
import com.woncoin.broker.blockchain.service.TransferApprovalOperations.ApprovalOrders;
import com.woncoin.common.exception.BusinessException;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
class TradeBlockchainConfiguration {

  @Bean
  SettlementOperations settlementOperations(
      ObjectProvider<ReservedExecutions> executions,
      ObjectProvider<SettlementTargets> targets,
      TradeDispatchAdapter dispatch,
      SettlementEvidenceVerifier verifier) {
    return new SettlementOperations(
        tradeId -> require(executions).requireReserved(tradeId),
        execution -> require(targets).resolve(execution),
        dispatch,
        verifier);
  }

  @Bean
  TransferApprovalOperations transferApprovalOperations(
      ObjectProvider<ApprovalOrders> orders,
      SepoliaTransferAllowances allowances,
      TradeDispatchAdapter dispatch) {
    return new TransferApprovalOperations(
        orderId -> require(orders).requireActiveSellOrder(orderId), allowances, dispatch);
  }

  private <T> T require(ObjectProvider<T> provider) {
    T dependency = provider.getIfAvailable();
    if (dependency == null) {
      throw new BusinessException(TRADE_LOOKUP_UNAVAILABLE);
    }
    return dependency;
  }
}
