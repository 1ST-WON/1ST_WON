package com.woncoin.broker.account.repository;

import com.woncoin.broker.account.dto.InvestorSetup.VerificationCreated;
import com.woncoin.broker.account.dto.InvestorSetup.VerificationRequest;
import com.woncoin.broker.account.dto.InvestorSetup.WalletBindingAccepted;
import com.woncoin.broker.account.dto.InvestorSetup.WalletBindingRequest;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class InvestorSetupRepository {

  private final JdbcClient jdbc;

  public Optional<ActiveBinding> findActiveBinding(UUID accountId, long chainId) {
    return jdbc.sql(
            """
            SELECT w.id, w.wallet_address FROM broker.wallet_bindings w
            JOIN broker.securities_accounts a ON a.id=w.account_id
            WHERE w.account_id=:accountId AND w.chain_id=:chainId AND w.status='ACTIVE'
              AND a.status='ACTIVE' AND a.trading_enabled
            """)
        .param("accountId", accountId)
        .param("chainId", chainId)
        .query((row, index) -> new ActiveBinding(row.getObject(1, UUID.class), row.getString(2)))
        .optional();
  }

  public record ActiveBinding(UUID id, String address) {}

  public Optional<VerificationCreated> createVerification(
      UUID investorId, long staffId, VerificationRequest request, Instant now) {
    return jdbc.sql(
            """
            INSERT INTO broker.investor_verifications
              (investor_id, verification_type, status, verified_by, verified_at, expires_at)
            SELECT id, :type, :status, :staffId, :now, :expiresAt
            FROM broker.investors WHERE id = :investorId
            RETURNING id, status
            """)
        .param("investorId", investorId)
        .param("type", request.verificationType())
        .param("status", request.outcome())
        .param("staffId", staffId)
        .param("now", Timestamp.from(now))
        .param(
            "expiresAt", request.expiresAt() == null ? null : Timestamp.from(request.expiresAt()))
        .query((row, index) ->
            new VerificationCreated(row.getObject("id", UUID.class), row.getString("status")))
        .optional();
  }

  public Optional<String> lockAccount(UUID accountId) {
    return jdbc.sql("SELECT status FROM broker.securities_accounts WHERE id = :id FOR UPDATE")
        .param("id", accountId)
        .query(String.class)
        .optional();
  }

  public Optional<WalletBindingAccepted> createBinding(
      UUID accountId, WalletBindingRequest request, Instant now) {
    return jdbc.sql(
            """
            INSERT INTO broker.wallet_bindings (account_id, chain_id, wallet_address, valid_from)
            VALUES (:accountId, :chainId, :walletAddress, :now)
            ON CONFLICT DO NOTHING
            RETURNING id, status
            """)
        .param("accountId", accountId)
        .param("chainId", request.chainId())
        .param("walletAddress", request.walletAddress())
        .param("now", Timestamp.from(now))
        .query((row, index) ->
            new WalletBindingAccepted(row.getObject("id", UUID.class), row.getString("status")))
        .optional();
  }
}
