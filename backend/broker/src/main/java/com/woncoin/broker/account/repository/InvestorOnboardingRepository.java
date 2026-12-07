package com.woncoin.broker.account.repository;

import com.woncoin.broker.account.dto.InvestorOnboarding.Account;
import com.woncoin.broker.account.dto.InvestorOnboarding.Filter;
import com.woncoin.broker.account.dto.InvestorOnboarding.Page;
import com.woncoin.broker.account.dto.InvestorOnboarding.Stage;
import com.woncoin.broker.blockchain.BlockchainAddress;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class InvestorOnboardingRepository {
  private static final String ACCOUNT_VIEW =
      """
      WITH accounts AS (
        SELECT a.id AS account_id, a.investor_id, a.status AS account_status,
               i.status AS investor_status, v.id AS verification_id, v.expires_at,
               CASE WHEN v.status='VERIFIED' AND v.expires_at<=:now THEN 'EXPIRED'
                    ELSE v.status END AS verification_status,
               w.wallet_address, w.status AS wallet_status, r.status AS identity_status,
               s.id AS security_id,
               (s.lifecycle_status NOT IN ('CLOSING','REDEEMING','EXTINGUISHED','CANCELLED')
                AND EXISTS (SELECT 1 FROM broker.contract_registrations c
                            WHERE c.security_id=s.id AND c.chain_id=:chainId
                              AND c.contract_type='TOKEN' AND c.status='VERIFIED')) AS security_ready,
               CASE
                 WHEN v.status IS DISTINCT FROM 'VERIFIED' OR v.verified_at IS NULL OR v.expires_at<=:now THEN 'VERIFICATION_REQUIRED'
                 WHEN w.id IS NULL THEN 'WALLET_REQUIRED'
                 WHEN r.status IN ('REGISTERED','VERIFIED') THEN 'IDENTITY_COMPLETE'
                 WHEN r.status='PENDING' THEN 'IDENTITY_PENDING'
                 ELSE 'IDENTITY_REQUIRED'
               END AS stage
        FROM broker.securities_accounts a
        JOIN broker.investors i ON i.id=a.investor_id
        LEFT JOIN broker.securities s ON s.id=:securityId
        LEFT JOIN LATERAL (
          SELECT id,status,verified_at,expires_at FROM broker.investor_verifications
          WHERE investor_id=a.investor_id AND verification_type='IDENTITY'
            AND (verified_at IS NULL OR verified_at<=:now)
          ORDER BY verified_at DESC NULLS LAST,id DESC LIMIT 1
        ) v ON true
        LEFT JOIN broker.wallet_bindings w ON w.account_id=a.id AND w.chain_id=:chainId
          AND w.status='ACTIVE' AND w.valid_to IS NULL AND w.valid_from<=:now
        LEFT JOIN broker.identity_registrations r ON r.security_id=s.id AND r.wallet_binding_id=w.id
        WHERE (CAST(:accountId AS uuid) IS NULL OR a.id=:accountId)
      )
      """;

  private final JdbcClient jdbc;

  public boolean securityExists(UUID id) {
    return jdbc.sql("SELECT EXISTS (SELECT 1 FROM broker.securities WHERE id=?)")
        .param(id)
        .query(Boolean.class)
        .single();
  }

  public Page list(Filter filter, long chainId, OffsetDateTime now, boolean walletOperator) {
    String where = " FROM accounts WHERE (CAST(:stage AS text) IS NULL OR stage=:stage)";
    String stage = filter.stage() == null ? null : filter.stage().name();
    long total =
        query("SELECT count(*)" + where, filter.securityId(), null, chainId, now)
            .param("stage", stage, Types.VARCHAR)
            .query(Long.class)
            .single();
    var items =
        query(
                "SELECT *" + where + " ORDER BY account_id LIMIT :size OFFSET :offset",
                filter.securityId(),
                null,
                chainId,
                now)
            .param("stage", stage, Types.VARCHAR)
            .param("size", filter.size())
            .param("offset", (long) filter.page() * filter.size())
            .query((row, index) -> account(row, walletOperator))
            .list();
    return new Page(items, filter.page(), filter.size(), total);
  }

  public Optional<Account> find(
      UUID accountId, UUID securityId, long chainId, OffsetDateTime now, boolean walletOperator) {
    return query("SELECT * FROM accounts", securityId, accountId, chainId, now)
        .query((row, index) -> account(row, walletOperator))
        .optional();
  }

  private JdbcClient.StatementSpec query(
      String select, UUID securityId, UUID accountId, long chainId, OffsetDateTime now) {
    return jdbc.sql(ACCOUNT_VIEW + select)
        .param("securityId", securityId, Types.OTHER)
        .param("accountId", accountId, Types.OTHER)
        .param("chainId", chainId)
        .param("now", now);
  }

  private Account account(ResultSet row, boolean walletOperator) throws SQLException {
    UUID accountId = row.getObject("account_id", UUID.class);
    UUID investorId = row.getObject("investor_id", UUID.class);
    UUID securityId = row.getObject("security_id", UUID.class);
    Stage stage = Stage.valueOf(row.getString("stage"));
    String accountStatus = row.getString("account_status");
    String identityStatus = row.getString("identity_status");
    var expiresAt = row.getObject("expires_at", OffsetDateTime.class);
    Map<String, String> links = new HashMap<>();
    if (!"SUSPENDED".equals(row.getString("investor_status")) && !"CLOSED".equals(accountStatus)) {
      links.put("verify", "/api/v1/investors/" + investorId + "/verifications");
      if ("ACTIVE".equals(accountStatus)) {
        if (walletOperator && stage == Stage.WALLET_REQUIRED) {
          links.put("bindWallet", "/api/v1/accounts/" + accountId + "/wallet-bindings");
        }
        if (stage == Stage.IDENTITY_REQUIRED
            && identityStatus == null
            && row.getBoolean("security_ready")) {
          links.put(
              "registerIdentity", "/api/v1/securities/" + securityId + "/identity-registrations");
        }
      }
    }
    return new Account(
        accountId,
        investorId,
        accountStatus,
        row.getObject("verification_id", UUID.class),
        row.getString("verification_status"),
        expiresAt == null ? null : expiresAt.toInstant(),
        BlockchainAddress.checksum(row.getString("wallet_address")),
        row.getString("wallet_status"),
        identityStatus,
        stage,
        Map.copyOf(links));
  }
}
