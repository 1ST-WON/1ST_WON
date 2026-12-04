package com.woncoin.broker.trading.repository;

import com.woncoin.broker.trading.dto.InvestorTradingRead.Cash;
import com.woncoin.broker.trading.dto.InvestorTradingRead.OrderConditions;
import com.woncoin.broker.trading.dto.InvestorTradingRead.Page;
import com.woncoin.broker.trading.dto.InvestorTradingRead.Position;
import com.woncoin.broker.trading.dto.InvestorTradingRead.Security;
import com.woncoin.broker.trading.dto.InvestorTradingRead.TradingStatus;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class InvestorTradingReadRepository {
  private static final String POSITION_COLUMNS =
      "SELECT security_id,confirmed_quantity,reserved_quantity FROM broker.positions";
  private static final String SECURITY_COLUMNS =
      "SELECT id,trading_status,fee_rate_bps FROM broker.securities";
  private final JdbcClient jdbc;

  public List<UUID> accounts(long actor, UUID requested) {
    return jdbc.sql(
            """
            SELECT a.id FROM broker.securities_accounts a
            JOIN broker.investors i ON i.id=a.investor_id
            WHERE i.mts_user_id=:actor AND i.status='ACTIVE'
              AND CASE WHEN CAST(:account AS uuid) IS NULL THEN a.status='ACTIVE' ELSE a.id=:account END
            ORDER BY a.id LIMIT 2
            """)
        .param("actor", actor)
        .param("account", requested, Types.OTHER)
        .query(UUID.class)
        .list();
  }

  public Cash cash(UUID account) {
    return jdbc.sql(
            """
            SELECT confirmed_amount-reserved_amount AS available,reserved_amount
            FROM broker.cash_balances WHERE account_id=?
            """)
        .param(account)
        .query((row, index) -> {
          String available = integer(row, 1);
          return new Cash(available, available, integer(row, 2));
        })
        .optional()
        .orElse(new Cash("0", "0", "0"));
  }

  public Page<Position> positions(UUID account, Instant asOf, int page, int size) {
    long count =
        jdbc.sql("SELECT count(*) FROM broker.positions WHERE account_id=?")
            .param(account)
            .query(Long.class)
            .single();
    var items =
        jdbc.sql(POSITION_COLUMNS + " WHERE account_id=? ORDER BY security_id LIMIT ? OFFSET ?")
            .params(account, size, (long) page * size)
            .query((row, index) -> position(row, asOf))
            .list();
    return new Page<>(items, page, size, count);
  }

  public Optional<Position> position(UUID account, UUID security, Instant asOf) {
    return jdbc.sql(POSITION_COLUMNS + " WHERE account_id=? AND security_id=?")
        .params(account, security)
        .query((row, index) -> position(row, asOf))
        .optional();
  }

  public Page<Security> securities(TradingStatus status, int page, int size) {
    String where =
        " WHERE trading_status=:status AND (trading_status<>'OPEN' OR lifecycle_status='ISSUED')";
    long count =
        jdbc.sql("SELECT count(*) FROM broker.securities" + where)
            .param("status", status.name())
            .query(Long.class)
            .single();
    var items =
        jdbc.sql(SECURITY_COLUMNS + where + " ORDER BY id LIMIT :size OFFSET :offset")
            .param("status", status.name())
            .param("size", size)
            .param("offset", (long) page * size)
            .query((row, index) -> security(row))
            .list();
    return new Page<>(items, page, size, count);
  }

  public Optional<Security> security(UUID id) {
    return jdbc.sql(SECURITY_COLUMNS + " WHERE id=?")
        .param(id)
        .query((row, index) -> security(row))
        .optional();
  }

  private Position position(ResultSet row, Instant asOf) throws SQLException {
    var confirmed = row.getBigDecimal(2).toBigIntegerExact();
    var reserved = row.getBigDecimal(3).toBigIntegerExact();
    return new Position(
        row.getObject(1, UUID.class),
        confirmed.toString(),
        reserved.toString(),
        confirmed.subtract(reserved).toString(),
        asOf);
  }

  private Security security(ResultSet row) throws SQLException {
    return new Security(
        row.getObject(1, UUID.class),
        TradingStatus.valueOf(row.getString(2)),
        new OrderConditions("1", "1"),
        row.getInt(3));
  }

  private String integer(ResultSet row, int column) throws SQLException {
    return row.getBigDecimal(column).toBigIntegerExact().toString();
  }
}
