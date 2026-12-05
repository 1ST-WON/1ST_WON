package com.woncoin.broker.distribution.repository;

import com.woncoin.common.mts.InvestorDistributions.Detail;
import com.woncoin.common.mts.InvestorDistributions.Page;
import com.woncoin.common.mts.InvestorDistributions.PageRequest;
import com.woncoin.common.mts.InvestorDistributions.PaymentStatus;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class DistributionReadRepository {
  private static final String COLUMNS =
      "SELECT r.id, r.record_at, l.eligible_quantity, l.payable_amount, l.status ";
  private static final String SCOPE =
      """
      FROM broker.investors i
      JOIN broker.securities_accounts a ON a.investor_id = i.id
      JOIN broker.distribution_lines l ON l.account_id = a.id
      JOIN broker.distribution_rounds r ON r.id = l.round_id
      WHERE i.mts_user_id = :actor
        AND (CAST(:security AS uuid) IS NULL OR r.security_id = :security)
      """;

  private final JdbcClient jdbc;

  public Page list(long actor, UUID security, PageRequest page) {
    long count = scoped("SELECT count(*) " + SCOPE, actor, security).query(Long.class).single();
    var items =
        scoped(
                COLUMNS + SCOPE + " ORDER BY r.record_at DESC, r.id ASC LIMIT :size OFFSET :offset",
                actor,
                security)
            .param("size", page.size())
            .param("offset", (long) page.page() * page.size())
            .query(DistributionReadRepository::map)
            .list();
    return new Page(items, page.page(), page.size(), count);
  }

  public Optional<Detail> detail(long actor, UUID round, UUID security) {
    return scoped(COLUMNS + SCOPE + " AND r.id = :round", actor, security)
        .param("round", round)
        .query(DistributionReadRepository::map)
        .optional();
  }

  private JdbcClient.StatementSpec scoped(String sql, long actor, UUID security) {
    return jdbc.sql(sql).param("actor", actor).param("security", security);
  }

  private static Detail map(ResultSet row, int index) throws SQLException {
    return new Detail(
        row.getObject(1, UUID.class),
        row.getObject(2, OffsetDateTime.class).toInstant(),
        row.getBigDecimal(3).toBigIntegerExact().toString(),
        row.getBigDecimal(4).toBigIntegerExact().toString(),
        PaymentStatus.valueOf(row.getString(5)));
  }
}
