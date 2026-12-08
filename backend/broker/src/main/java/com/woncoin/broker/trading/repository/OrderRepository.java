package com.woncoin.broker.trading.repository;

import com.woncoin.broker.trading.TradeAmounts;
import com.woncoin.broker.trading.dto.ExecutionApi.Page;
import com.woncoin.broker.trading.dto.OrderApi.Create;
import com.woncoin.broker.trading.dto.OrderApi.InvestorOrder;
import com.woncoin.broker.trading.dto.OrderApi.OrderStatus;
import com.woncoin.broker.trading.dto.OrderApi.Side;
import com.woncoin.broker.trading.dto.OrderApi.StaffFilter;
import com.woncoin.broker.trading.dto.OrderApi.StaffOrder;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class OrderRepository {
  private static final String FILTER =
      """
      FROM broker.trade_orders o
      JOIN broker.securities_accounts a ON a.id=o.account_id
      JOIN broker.investors i ON i.id=a.investor_id
      JOIN broker.securities sec ON sec.id=o.security_id
      WHERE (CAST(:actor AS bigint) IS NULL OR (i.mts_user_id=:actor AND i.status='ACTIVE'))
        AND (CAST(:security AS uuid) IS NULL OR o.security_id=:security)
        AND (CAST(:status AS text) IS NULL OR o.status=:status)
      """;
  private static final String PROJECTION =
      """
      SELECT o.*,sec.security_code,sec.name AS product_name,sec.fee_rate_bps,COALESCE((SELECT SUM(r.reserved_quantity) FROM broker.order_reservations r
          WHERE r.order_id=o.id AND r.status IN ('RESERVED','PARTIALLY_CONSUMED')),0) AS active_quantity,
        COALESCE((SELECT SUM(r.reserved_amount) FROM broker.order_reservations r
          WHERE r.order_id=o.id AND r.status IN ('RESERVED','PARTIALLY_CONSUMED')),0) AS active_cash
      """;
  private final JdbcClient jdbc;

  public Optional<SellReservation> findActiveSellReservation(UUID orderId) {
    return jdbc.sql(
            """
            SELECT o.security_id, o.account_id, SUM(r.reserved_quantity)
            FROM broker.trade_orders o
            JOIN broker.order_reservations r ON r.order_id=o.id AND r.asset_type='SECURITY'
            WHERE o.id=:id AND o.side='SELL' AND o.status IN ('OPEN','PARTIALLY_FILLED')
              AND r.status IN ('RESERVED','PARTIALLY_CONSUMED') AND r.reserved_quantity>0
            GROUP BY o.security_id, o.account_id
            """)
        .param("id", orderId)
        .query((row, index) ->
            new SellReservation(
                row.getObject(1, UUID.class),
                row.getObject(2, UUID.class),
                row.getBigDecimal(3).toBigIntegerExact()))
        .optional();
  }

  public record SellReservation(UUID securityId, UUID accountId, BigInteger quantity) {}

  public boolean eligible(long actor, UUID account) {
    return jdbc.sql(
            """
            SELECT 1 FROM broker.securities_accounts a
            JOIN broker.investors i ON i.id=a.investor_id
            WHERE a.id=? AND i.mts_user_id=? AND i.status='ACTIVE'
              AND a.status='ACTIVE' AND a.trading_enabled FOR SHARE OF a,i
            """)
        .params(account, actor)
        .query(Integer.class)
        .optional()
        .isPresent();
  }

  public boolean changeReserved(
      UUID account, UUID security, boolean cash, BigDecimal signedQuantity) {
    if (cash) {
      return jdbc.sql(
                  """
                  UPDATE broker.cash_balances SET reserved_amount=reserved_amount+:delta,version=version+1
                  WHERE account_id=:account AND reserved_amount+:delta BETWEEN 0 AND confirmed_amount
                  """)
              .param("delta", signedQuantity)
              .param("account", account)
              .update()
          == 1;
    }
    return jdbc.sql(
                """
                UPDATE broker.positions SET reserved_quantity=reserved_quantity+:delta
                WHERE account_id=:account AND security_id=:security
                  AND reserved_quantity+:delta BETWEEN 0 AND confirmed_quantity
                """)
            .param("delta", signedQuantity)
            .param("account", account)
            .param("security", security)
            .update()
        == 1;
  }

  public UUID create(
      Create input, BigInteger quantity, BigDecimal limitPrice, BigDecimal reservation) {
    UUID order =
        jdbc.sql(
                """
                INSERT INTO broker.trade_orders(account_id,security_id,side,quantity,limit_price,status)
                VALUES (?,?,?,?,?,'OPEN') RETURNING id
                """)
            .params(
                input.accountId(), input.securityId(), input.side().name(), quantity, limitPrice)
            .query(UUID.class)
            .single();
    boolean cash = input.side() == Side.BUY;
    jdbc.sql(
            """
            INSERT INTO broker.order_reservations(order_id,asset_type,reserved_amount,reserved_quantity)
            VALUES (?,?,?,?)
            """)
        .params(
            order,
            cash ? "CASH" : "SECURITY",
            cash ? reservation : BigDecimal.ZERO,
            cash ? BigDecimal.ZERO : reservation)
        .update();
    return order;
  }

  public Optional<UUID> ownedSecurity(long actor, UUID id) {
    return filtered("SELECT o.security_id " + FILTER + " AND o.id=:id", actor, null, null)
        .param("id", id)
        .query(UUID.class)
        .optional();
  }

  public Optional<LockedOrder> lockOrder(long actor, UUID id) {
    return filtered(
            """
            SELECT o.id,o.security_id,o.account_id,o.side,o.status,o.version,
                   o.quantity-o.filled_quantity-o.canceled_quantity AS remaining
            """
                + FILTER
                + " AND o.id=:id FOR UPDATE OF o",
            actor,
            null,
            null)
        .param("id", id)
        .query((r, i) ->
            new LockedOrder(
                r.getObject(1, UUID.class),
                r.getObject(2, UUID.class),
                r.getObject(3, UUID.class),
                Side.valueOf(r.getString(4)),
                OrderStatus.valueOf(r.getString(5)),
                r.getLong(6),
                r.getBigDecimal(7).toBigIntegerExact()))
        .optional();
  }

  public void subtractReservation(UUID reservation, boolean cash, BigDecimal amount) {
    jdbc.sql(
            """
            UPDATE broker.order_reservations SET reserved_amount=reserved_amount-:cash,
              reserved_quantity=reserved_quantity-:quantity,
              status=CASE WHEN reserved_amount=:cash AND reserved_quantity=:quantity
                          THEN 'RELEASED' ELSE 'PARTIALLY_CONSUMED' END
            WHERE id=:id
            """)
        .param("cash", cash ? amount : BigDecimal.ZERO)
        .param("quantity", cash ? BigDecimal.ZERO : amount)
        .param("id", reservation)
        .update();
  }

  public UUID cancel(UUID id, BigInteger remaining) {
    jdbc.sql(
            """
            UPDATE broker.trade_orders SET status='CANCELLED',
                canceled_quantity=canceled_quantity+?,version=version+1 WHERE id=?
            """)
        .params(remaining, id)
        .update();
    return jdbc.sql(
            "INSERT INTO broker.order_cancellations(order_id,canceled_quantity,canceled_at) VALUES (?,?,now()) RETURNING id")
        .params(id, remaining)
        .query(UUID.class)
        .single();
  }

  public String pendingQuantity(UUID order) {
    return jdbc.sql(
            """
            SELECT COALESCE(SUM(e.quantity),0)::text FROM broker.executions e
            WHERE (e.buy_order_id=:order OR e.sell_order_id=:order) AND EXISTS (
                SELECT 1 FROM broker.execution_reservations r WHERE r.execution_id=e.id
                  AND r.status='RESERVED')
            """)
        .param("order", order)
        .query(String.class)
        .single();
  }

  public Optional<InvestorOrder> investorOrder(long actor, UUID id) {
    return filtered(PROJECTION + FILTER + " AND o.id=:id", actor, null, null)
        .param("id", id)
        .query((r, i) -> investor(r))
        .optional();
  }

  public Optional<StaffOrder> staffOrder(UUID id) {
    return filtered(PROJECTION + FILTER + " AND o.id=:id", null, null, null)
        .param("id", id)
        .query((r, i) -> staff(r))
        .optional();
  }

  public Page<InvestorOrder> investorOrders(long actor, OrderStatus status, int page, int size) {
    var rows = paged(actor, null, status, page, size).query((r, i) -> investor(r)).list();
    return new Page<>(rows, page, size, count(actor, null, status));
  }

  public Page<StaffOrder> staffOrders(StaffFilter filter) {
    String where =
        FILTER
            + """
              AND (CAST(:orderId AS uuid) IS NULL OR o.id=:orderId)
              AND (CAST(:side AS text) IS NULL OR o.side=:side)
              AND (CAST(:code AS text) IS NULL OR strpos(lower(sec.security_code),lower(:code))>0)
              AND (CAST(:name AS text) IS NULL OR strpos(lower(sec.name),lower(:name))>0)
              AND (CAST(:from AS timestamptz) IS NULL OR o.created_at>=:from)
              AND (CAST(:until AS timestamptz) IS NULL OR o.created_at<:until)
            """;
    long count = staffQuery("SELECT count(*) " + where, filter).query(Long.class).single();
    var rows =
        staffQuery(
                PROJECTION
                    + where
                    + " ORDER BY o.created_at DESC,o.id DESC LIMIT :size OFFSET :offset",
                filter)
            .param("size", filter.size())
            .param("offset", (long) filter.page() * filter.size())
            .query((r, i) -> staff(r))
            .list();
    return new Page<>(rows, filter.page(), filter.size(), count);
  }

  private JdbcClient.StatementSpec staffQuery(String sql, StaffFilter filter) {
    return filtered(sql, null, filter.securityId(), filter.status())
        .param("orderId", filter.orderId(), Types.OTHER)
        .param("side", filter.side() == null ? null : filter.side().name(), Types.VARCHAR)
        .param("code", filter.securityCode(), Types.VARCHAR)
        .param("name", filter.productName(), Types.VARCHAR)
        .param("from", timestamp(filter.from()), Types.TIMESTAMP_WITH_TIMEZONE)
        .param("until", timestamp(filter.until()), Types.TIMESTAMP_WITH_TIMEZONE);
  }

  private OffsetDateTime timestamp(Instant value) {
    return value == null ? null : value.atOffset(ZoneOffset.UTC);
  }

  private JdbcClient.StatementSpec paged(
      Long actor, UUID security, OrderStatus status, int page, int size) {
    return filtered(
            PROJECTION
                + FILTER
                + " ORDER BY o.created_at DESC,o.id DESC LIMIT :size OFFSET :offset",
            actor,
            security,
            status)
        .param("size", size)
        .param("offset", (long) page * size);
  }

  private long count(Long actor, UUID security, OrderStatus status) {
    return filtered("SELECT count(*) " + FILTER, actor, security, status)
        .query(Long.class)
        .single();
  }

  private JdbcClient.StatementSpec filtered(
      String sql, Long actor, UUID security, OrderStatus status) {
    return jdbc.sql(sql)
        .param("actor", actor, Types.BIGINT)
        .param("security", security, Types.OTHER)
        .param("status", status == null ? null : status.name(), Types.VARCHAR);
  }

  private InvestorOrder investor(ResultSet r) throws SQLException {
    boolean buy = "BUY".equals(r.getString("side"));
    var quantity = r.getBigDecimal("quantity");
    var limitPrice = r.getBigDecimal("limit_price");
    var estimatedFee = TradeAmounts.fee(quantity.multiply(limitPrice), r.getInt("fee_rate_bps"));
    var remaining =
        integer(r, "quantity")
            .subtract(integer(r, "filled_quantity"))
            .subtract(integer(r, "canceled_quantity"));
    return new InvestorOrder(
        r.getObject("id", UUID.class),
        OrderStatus.valueOf(r.getString("status")),
        integer(r, "filled_quantity").toString(),
        remaining.toString(),
        buy ? null : integer(r, "active_quantity").toString(),
        buy ? integer(r, "active_cash").toString() : null,
        limitPrice.toPlainString(),
        estimatedFee.toPlainString(),
        r.getLong("version"));
  }

  private StaffOrder staff(ResultSet r) throws SQLException {
    return new StaffOrder(
        r.getObject("id", UUID.class),
        Side.valueOf(r.getString("side")),
        integer(r, "quantity").toString(),
        integer(r, "filled_quantity").toString(),
        integer(r, "active_quantity").toString(),
        OrderStatus.valueOf(r.getString("status")),
        r.getObject("security_id", UUID.class),
        r.getString("security_code"),
        r.getString("product_name"),
        r.getObject("account_id", UUID.class),
        integer(r, "limit_price").toString(),
        integer(r, "quantity")
            .subtract(integer(r, "filled_quantity"))
            .subtract(integer(r, "canceled_quantity"))
            .toString(),
        integer(r, "canceled_quantity").toString(),
        r.getObject("created_at", OffsetDateTime.class).toInstant());
  }

  private BigInteger integer(ResultSet row, String field) throws SQLException {
    return row.getBigDecimal(field).toBigIntegerExact();
  }

  public record LockedOrder(
      UUID id,
      UUID securityId,
      UUID accountId,
      Side side,
      OrderStatus status,
      long version,
      BigInteger remaining) {}
}
