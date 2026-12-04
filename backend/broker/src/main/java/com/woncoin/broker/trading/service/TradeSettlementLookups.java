package com.woncoin.broker.trading.service;

import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.NOT_FOUND;
import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.OPERATOR_UNCONFIGURED;
import static com.woncoin.broker.blockchain.BlockchainQueryErrorCode.TRADE_LOOKUP_UNAVAILABLE;

import com.woncoin.broker.account.repository.InvestorSetupRepository;
import com.woncoin.broker.blockchain.repository.ChainRegistrationRepository;
import com.woncoin.broker.blockchain.repository.ChainRegistrationRepository.TradingContracts;
import com.woncoin.broker.blockchain.service.SettlementOperations.ReservedExecution;
import com.woncoin.broker.blockchain.service.SettlementOperations.SettlementTargets;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.Binding;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.ExpectedSettlement;
import com.woncoin.broker.blockchain.service.TransferApprovalOperations.ApprovalOrder;
import com.woncoin.broker.blockchain.service.TransferApprovalOperations.ApprovalOrders;
import com.woncoin.broker.trading.repository.OrderRepository;
import com.woncoin.common.exception.BusinessException;
import java.util.Locale;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class TradeSettlementLookups implements ApprovalOrders, SettlementTargets {
  private static final long SEPOLIA_CHAIN_ID = 11_155_111;

  private final OrderRepository orders;
  private final InvestorSetupRepository investors;
  private final ChainRegistrationRepository registrations;
  private final Environment environment;

  @Override
  public ApprovalOrder requireActiveSellOrder(UUID sellOrderId) {
    var order =
        orders
            .findActiveSellReservation(sellOrderId)
            .orElseThrow(() -> new BusinessException(NOT_FOUND));
    var contracts = contracts(order.securityId());
    return new ApprovalOrder(
        sellOrderId,
        order.securityId(),
        SEPOLIA_CHAIN_ID,
        binding(order.accountId()),
        contracts.token(),
        contracts.settlement(),
        order.quantity());
  }

  @Override
  public ExpectedSettlement resolve(ReservedExecution execution) {
    var contracts = contracts(execution.securityId());
    String operator = environment.getProperty("BLOCKCHAIN_OPERATOR_ADDRESS", "");
    if (!operator.matches("0x[0-9a-fA-F]{40}") || operator.matches("0x0{40}")) {
      throw new BusinessException(OPERATOR_UNCONFIGURED);
    }
    return new ExpectedSettlement(
        operator.toLowerCase(Locale.ROOT),
        contracts.token(),
        contracts.settlement(),
        binding(execution.sellerAccountId()),
        binding(execution.buyerAccountId()),
        execution.quantity());
  }

  private TradingContracts contracts(UUID securityId) {
    var contracts =
        registrations
            .findTradingContracts(securityId, SEPOLIA_CHAIN_ID)
            .orElseThrow(() -> new BusinessException(NOT_FOUND));
    if (!"VERIFIED".equals(contracts.status())) {
      throw new BusinessException(TRADE_LOOKUP_UNAVAILABLE);
    }
    if (contracts.settlement() == null) {
      throw new BusinessException(NOT_FOUND);
    }
    return contracts;
  }

  private Binding binding(UUID accountId) {
    var binding =
        investors
            .findActiveBinding(accountId, SEPOLIA_CHAIN_ID)
            .orElseThrow(() -> new BusinessException(NOT_FOUND));
    return new Binding(binding.id(), binding.address());
  }
}
