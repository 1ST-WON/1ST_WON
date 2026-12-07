package com.woncoin.broker.trading.repository;

import com.woncoin.broker.blockchain.service.SettlementOperations.ReservedExecution;
import com.woncoin.broker.trading.dto.ExecutionApi.ExecutionStatus;
import com.woncoin.broker.trading.dto.ExecutionApi.HistoryFilter;
import com.woncoin.broker.trading.dto.ExecutionApi.InvestorExecution;
import com.woncoin.broker.trading.dto.ExecutionApi.Page;
import com.woncoin.broker.trading.dto.ExecutionApi.PageFilter;
import com.woncoin.broker.trading.dto.ExecutionApi.Position;
import com.woncoin.broker.trading.dto.ExecutionApi.Request;
import com.woncoin.broker.trading.dto.ExecutionApi.RightsEvent;
import com.woncoin.broker.trading.dto.ExecutionApi.StaffExecution;
import com.woncoin.broker.trading.dto.ExecutionApi.StaffFilter;
import com.woncoin.broker.trading.dto.ExecutionApi.Status;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class ExecutionRepository {
  private static final String STATUS_COLUMNS =
      """
      CASE a.submission_status WHEN 'FINALIZED' THEN 'FINALIZED' WHEN 'REVERTED' THEN 'REVERTED'
        WHEN 'UNKNOWN' THEN 'UNKNOWN' WHEN 'MINED' THEN 'MINED'
        WHEN 'SUBMITTED' THEN 'SUBMITTED' ELSE 'PENDING' END,
      COALESCE(c.status,'PENDING'),
      CASE WHEN e.status='COMPLETED' THEN 'APPLIED'
           WHEN EXISTS (SELECT 1 FROM broker.reconciliation_cases r
                        WHERE r.operation_id=o.id AND r.status<>'RESOLVED'
                          AND r.difference_code='BC-008') THEN 'MISMATCH'
           WHEN e.failure_code='BC-007' THEN 'FAILED' ELSE 'PENDING' END,
      a.tx_hash
      """;
  private static final String STATUS_JOINS =
      """
      LEFT JOIN broker.cash_settlements c ON c.execution_id=e.id
      LEFT JOIN broker.chain_operations o ON o.business_id=e.id AND o.operation_type='EXECUTION'
      LEFT JOIN LATERAL (
          SELECT at.submission_status,at.tx_hash,at.finalized_at FROM broker.chain_attempts at
          JOIN broker.chain_operation_steps s ON s.id=at.step_id
          WHERE at.operation_id=o.id AND s.step_type='TRANSFER'
          ORDER BY at.signed_at DESC NULLS LAST,at.id DESC LIMIT 1
      ) a ON true
      """;
  private static final String INVESTOR_FILTER =
      """
      WHERE (CAST(:security AS uuid) IS NULL OR e.security_id=:security)
        AND (CAST(:status AS text) IS NULL OR e.status=:status)
        AND EXISTS (
            SELECT 1 FROM broker.trade_orders owned
            JOIN broker.securities_accounts account ON account.id=owned.account_id
            JOIN broker.investors i ON i.id=account.investor_id
            WHERE owned.id IN (e.buy_order_id,e.sell_order_id)
              AND i.mts_user_id=:actor AND i.status='ACTIVE'
              AND (CAST(:order AS uuid) IS NULL OR owned.id=:order)
        )
      """;
  private final JdbcClient jdbc;

  public void lockTrade(String tradeId) {
    jdbc.sql("SELECT pg_advisory_xact_lock(hashtextextended(:tradeId, 26))")
        .param("tradeId", tradeId)
        .query((row, index) -> Boolean.TRUE)
        .single();
  }

  public Optional<Security> lockSecurity(UUID securityId) {
    return jdbc.sql(
            "SELECT lifecycle_status, trading_status, fee_rate_bps FROM broker.securities WHERE id=? FOR UPDATE")
        .param(securityId)
        .query((row, index) ->
            new Security(
                "ISSUED".equals(row.getString(1)) && "OPEN".equals(row.getString(2)),
                row.getInt(3)))
        .optional();
  }

  public boolean securityExists(UUID securityId) {
    return jdbc.sql("SELECT EXISTS (SELECT 1 FROM broker.securities WHERE id=?)")
        .param(securityId)
        .query(Boolean.class)
        .single();
  }

  public List<Order> lockOrders(UUID buyId, UUID sellId) {
    return jdbc.sql(
            """
            SELECT o.id,o.security_id,o.account_id,a.institution_id,o.side,o.status,o.limit_price,
                   o.quantity-o.filled_quantity-o.canceled_quantity AS remaining,
                   a.status='ACTIVE' AND a.trading_enabled AS eligible
            FROM broker.trade_orders o JOIN broker.securities_accounts a ON a.id=o.account_id
            WHERE o.id IN (?,?) ORDER BY o.id FOR UPDATE OF o
            """)
        .params(buyId, sellId)
        .query((row, index) ->
            new Order(
                row.getObject(1, UUID.class),
                row.getObject(2, UUID.class),
                row.getObject(3, UUID.class),
                row.getObject(4, UUID.class),
                row.getString(5),
                row.getString(6),
                row.getBigDecimal(7),
                row.getBigDecimal(8).toBigIntegerExact(),
                row.getBoolean(9)))
        .list();
  }

  public List<Reservation> availableReservations(UUID orderId, boolean cash) {
    String column = cash ? "reserved_amount" : "reserved_quantity";
    return jdbc.sql(
            """
            SELECT r.id, r.%1$s - COALESCE((
                SELECT SUM(er.%1$s) FROM broker.execution_reservations er
                WHERE er.reservation_id=r.id AND er.status='RESERVED'
            ),0) AS available
            FROM broker.order_reservations r
            WHERE r.order_id=? AND r.asset_type=? AND r.status IN ('RESERVED','PARTIALLY_CONSUMED')
            ORDER BY r.id FOR UPDATE OF r
            """
                .formatted(column))
        .params(orderId, cash ? "CASH" : "SECURITY")
        .query((row, index) -> new Reservation(row.getObject(1, UUID.class), row.getBigDecimal(2)))
        .list();
  }

  public Optional<Request> findInput(String tradeId) {
    return jdbc.sql(
            """
            SELECT security_id,buy_order_id,sell_order_id,quantity,price,executed_at
            FROM broker.executions WHERE trade_id=?
            """)
        .param(tradeId)
        .query((row, index) ->
            new Request(
                tradeId,
                row.getObject(1, UUID.class),
                row.getObject(2, UUID.class),
                row.getObject(3, UUID.class),
                text(row, 4),
                text(row, 5),
                instant(row, 6)))
        .optional();
  }

  public List<String> awaitingSettlement() {
    return jdbc.sql(
            """
            SELECT candidate.trade_id FROM (
                SELECT DISTINCT ON (e.security_id) e.trade_id,e.executed_at,e.id
                FROM broker.executions e
                WHERE e.status IN ('PENDING','PROCESSING')
                  AND NOT EXISTS (SELECT 1 FROM broker.executions h
                                  WHERE h.security_id=e.security_id AND h.status='ON_HOLD')
                ORDER BY e.security_id,(e.status='PROCESSING') DESC,e.executed_at,e.id
            ) candidate ORDER BY candidate.executed_at,candidate.id LIMIT 50
            """)
        .query(String.class)
        .list();
  }

  public void markProcessing(String tradeId) {
    jdbc.sql(
            "UPDATE broker.executions SET status='PROCESSING' WHERE trade_id=? AND status='PENDING'")
        .param(tradeId)
        .update();
  }

  public void holdSettlement(String tradeId, String failureCode) {
    jdbc.sql(
            """
            UPDATE broker.executions SET status='ON_HOLD',failure_code=?
            WHERE trade_id=? AND status IN ('PENDING','PROCESSING')
            """)
        .params(failureCode, tradeId)
        .update();
  }

  public Optional<ReservedExecution> findReservedExecution(String tradeId) {
    return jdbc.sql(
            """
            SELECT e.id,e.security_id,seller.account_id,buyer.account_id,e.quantity
            FROM broker.executions e
            JOIN broker.trade_orders seller ON seller.id=e.sell_order_id AND seller.side='SELL'
            JOIN broker.trade_orders buyer ON buyer.id=e.buy_order_id AND buyer.side='BUY'
            JOIN broker.cash_settlements c ON c.execution_id=e.id AND c.status='RESERVED'
            JOIN LATERAL (
                SELECT SUM(er.reserved_quantity) FILTER (
                           WHERE r.order_id=e.sell_order_id AND r.asset_type='SECURITY') AS quantity,
                       SUM(er.reserved_amount) FILTER (
                           WHERE r.order_id=e.buy_order_id AND r.asset_type='CASH') AS amount
                FROM broker.execution_reservations er
                JOIN broker.order_reservations r ON r.id=er.reservation_id
                WHERE er.execution_id=e.id AND er.status='RESERVED'
                  AND r.status IN ('RESERVED','PARTIALLY_CONSUMED')
            ) allocation ON allocation.quantity=e.quantity
                        AND allocation.amount=c.gross_amount+c.buy_fee
            WHERE e.trade_id=? AND e.status IN ('PENDING','PROCESSING')
            """)
        .param(tradeId)
        .query((row, index) ->
            new ReservedExecution(
                row.getObject(1, UUID.class),
                tradeId,
                row.getObject(2, UUID.class),
                row.getObject(3, UUID.class),
                row.getObject(4, UUID.class),
                row.getBigDecimal(5).toBigIntegerExact()))
        .optional();
  }

  public UUID insertExecution(Request input, BigInteger quantity, BigDecimal price) {
    return jdbc.sql(
            """
            INSERT INTO broker.executions
                (trade_id,security_id,buy_order_id,sell_order_id,quantity,price,executed_at)
            VALUES (?,?,?,?,?,?,?) RETURNING id
            """)
        .params(
            input.tradeId(),
            input.securityId(),
            input.buyOrderId(),
            input.sellOrderId(),
            quantity,
            price,
            timestamp(input.executedAt()))
        .query(UUID.class)
        .single();
  }

  public void reserve(UUID execution, UUID reservation, BigDecimal amount, boolean cash) {
    jdbc.sql(
            """
            INSERT INTO broker.execution_reservations
                (execution_id,reservation_id,reserved_quantity,reserved_amount)
            VALUES (?,?,?,?)
            """)
        .params(
            execution,
            reservation,
            cash ? BigDecimal.ZERO : amount,
            cash ? amount : BigDecimal.ZERO)
        .update();
  }

  public void reserveCashSettlement(UUID execution, BigDecimal gross, BigDecimal fee) {
    jdbc.sql(
            """
            INSERT INTO broker.cash_settlements
                (execution_id,gross_amount,buy_fee,sell_fee,status) VALUES (?,?,?,?,'RESERVED')
            """)
        .params(execution, gross, fee, fee)
        .update();
  }

  public void recordFill(UUID orderId, BigInteger quantity) {
    jdbc.sql(
            """
            UPDATE broker.trade_orders
            SET filled_quantity=filled_quantity+:quantity, version=version+1,
                status=CASE WHEN filled_quantity+:quantity=quantity THEN 'FILLED' ELSE 'PARTIALLY_FILLED' END
            WHERE id=:id
            """)
        .param("quantity", quantity)
        .param("id", orderId)
        .update();
  }

  public Optional<Status> findStatus(String tradeId) {
    return jdbc.sql(
            "SELECT e.status, "
                + STATUS_COLUMNS
                + "FROM broker.executions e "
                + STATUS_JOINS
                + "WHERE e.trade_id=?")
        .param(tradeId)
        .query((row, index) ->
            new Status(
                tradeId,
                row.getString(1),
                row.getString(2),
                row.getString(3),
                row.getString(4),
                row.getString(5)))
        .optional();
  }

  public Page<StaffExecution> staffExecutions(StaffFilter filter) {
    int page = filter.page();
    int size = filter.size();
    String securities = " FROM broker.executions e JOIN broker.securities s ON s.id=e.security_id ";
    String where =
        """
        WHERE (CAST(:orderId AS uuid) IS NULL OR :orderId IN (e.buy_order_id,e.sell_order_id))
          AND (CAST(:tradeId AS text) IS NULL OR e.trade_id=:tradeId)
          AND (CAST(:securityCode AS text) IS NULL OR strpos(lower(s.security_code),lower(:securityCode))>0)
          AND (CAST(:productName AS text) IS NULL OR strpos(lower(s.name),lower(:productName))>0)
          AND (CAST(:from AS timestamptz) IS NULL OR e.executed_at>=:from)
          AND (CAST(:until AS timestamptz) IS NULL OR e.executed_at<:until)
        """;
    long count =
        staffQuery("SELECT count(*)" + securities + where, filter).query(Long.class).single();
    String projection =
        """
        SELECT e.trade_id,e.security_id,s.security_code,s.name,b.account_id,d.account_id,o.id,
               e.quantity,e.price,e.executed_at,c.settled_at,c.gross_amount,c.buy_fee,c.sell_fee,
               c.gross_amount+c.buy_fee,c.gross_amount-c.sell_fee,e.status,
        """;
    String joins =
        """
        JOIN broker.trade_orders b ON b.id=e.buy_order_id
        JOIN broker.trade_orders d ON d.id=e.sell_order_id
        """;
    var items =
        staffQuery(
                projection
                    + STATUS_COLUMNS
                    + ", a.finalized_at "
                    + securities
                    + joins
                    + STATUS_JOINS
                    + where
                    + "ORDER BY e.executed_at DESC,e.id DESC LIMIT :size OFFSET :offset",
                filter)
            .param("size", size)
            .param("offset", (long) page * size)
            .query((row, index) ->
                new StaffExecution(
                    row.getString(1),
                    row.getObject(2, UUID.class),
                    row.getString(3),
                    row.getString(4),
                    row.getObject(5, UUID.class),
                    row.getObject(6, UUID.class),
                    row.getObject(7, UUID.class),
                    text(row, 8),
                    text(row, 9),
                    instant(row, 10),
                    instant(row, 11),
                    text(row, 12),
                    text(row, 13),
                    text(row, 14),
                    text(row, 15),
                    text(row, 16),
                    row.getString(17),
                    row.getString(18),
                    row.getString(19),
                    row.getString(20),
                    row.getString(21),
                    instant(row, 22)))
            .list();
    return new Page<>(items, page, size, count);
  }

  private JdbcClient.StatementSpec staffQuery(String sql, StaffFilter filter) {
    return jdbc.sql(sql)
        .param("orderId", filter.orderId(), Types.OTHER)
        .param("tradeId", filter.tradeId(), Types.VARCHAR)
        .param("securityCode", filter.securityCode(), Types.VARCHAR)
        .param("productName", filter.productName(), Types.VARCHAR)
        .param("from", timestamp(filter.from()), Types.TIMESTAMP_WITH_TIMEZONE)
        .param("until", timestamp(filter.until()), Types.TIMESTAMP_WITH_TIMEZONE);
  }

  public Page<InvestorExecution> investorExecutions(
      long actor, UUID order, UUID security, ExecutionStatus status, int page, int size) {
    long count =
        investorQuery(
                "SELECT count(*) FROM broker.executions e " + INVESTOR_FILTER,
                actor,
                order,
                security,
                status)
            .query(Long.class)
            .single();
    var items =
        investorQuery(
                investorSelect()
                    + "ORDER BY e.executed_at DESC,e.id DESC LIMIT :size OFFSET :offset",
                actor,
                order,
                security,
                status)
            .param("size", size)
            .param("offset", (long) page * size)
            .query((row, index) -> investorExecution(row))
            .list();
    return new Page<>(items, page, size, count);
  }

  public Optional<InvestorExecution> investorExecution(long actor, String tradeId) {
    return investorQuery(investorSelect() + " AND e.trade_id=:tradeId", actor, null, null, null)
        .param("tradeId", tradeId)
        .query((row, index) -> investorExecution(row))
        .optional();
  }

  private String investorSelect() {
    return "SELECT e.trade_id,e.quantity,e.price,e.executed_at, "
        + STATUS_COLUMNS
        + "FROM broker.executions e "
        + STATUS_JOINS
        + INVESTOR_FILTER;
  }

  private JdbcClient.StatementSpec investorQuery(
      String sql, long actor, UUID order, UUID security, ExecutionStatus status) {
    return jdbc.sql(sql)
        .param("actor", actor)
        .param("order", order, Types.OTHER)
        .param("security", security, Types.OTHER)
        .param("status", status == null ? null : status.name(), Types.VARCHAR);
  }

  private InvestorExecution investorExecution(ResultSet row) throws SQLException {
    return new InvestorExecution(
        row.getString(1),
        text(row, 2),
        text(row, 3),
        instant(row, 4),
        row.getString(6),
        row.getString(5),
        row.getString(7));
  }

  public Page<Position> positions(UUID securityId, PageFilter filter) {
    String where =
        " FROM broker.positions WHERE security_id=:securityId"
            + " AND (CAST(:accountId AS uuid) IS NULL OR account_id=:accountId)";
    long count =
        positionQuery("SELECT count(*)" + where, securityId, filter).query(Long.class).single();
    var items =
        positionQuery(
                "SELECT account_id,confirmed_quantity,reserved_quantity"
                    + where
                    + " ORDER BY account_id LIMIT :size OFFSET :offset",
                securityId,
                filter)
            .param("size", filter.size())
            .param("offset", (long) filter.page() * filter.size())
            .query((row, index) ->
                new Position(row.getObject(1, UUID.class), text(row, 2), text(row, 3)))
            .list();
    return new Page<>(items, filter.page(), filter.size(), count);
  }

  public Page<RightsEvent> history(UUID securityId, HistoryFilter filter) {
    String where =
        """
         FROM broker.rights_ledger_entries WHERE security_id=:securityId
           AND (CAST(:accountId AS uuid) IS NULL OR account_id=:accountId)
           AND (CAST(:entry AS text) IS NULL OR entry_type=:entry)
           AND (CAST(:from AS timestamptz) IS NULL OR posted_at>=:from)
           AND (CAST(:to AS timestamptz) IS NULL OR posted_at<:to)
        """;
    long count =
        historyQuery("SELECT count(*)" + where, securityId, filter).query(Long.class).single();
    var items =
        historyQuery(
                "SELECT id,signed_quantity,tx_hash,posted_at"
                    + where
                    + " ORDER BY posted_at DESC,id DESC LIMIT :size OFFSET :offset",
                securityId,
                filter)
            .param("size", filter.size())
            .param("offset", (long) filter.page() * filter.size())
            .query((row, index) ->
                new RightsEvent(
                    row.getObject(1, UUID.class), text(row, 2), row.getString(3), instant(row, 4)))
            .list();
    return new Page<>(items, filter.page(), filter.size(), count);
  }

  private JdbcClient.StatementSpec positionQuery(String sql, UUID securityId, PageFilter filter) {
    return jdbc.sql(sql)
        .param("securityId", securityId)
        .param("accountId", filter.accountId(), Types.OTHER);
  }

  private JdbcClient.StatementSpec historyQuery(String sql, UUID securityId, HistoryFilter filter) {
    return jdbc.sql(sql)
        .param("securityId", securityId)
        .param("accountId", filter.accountId(), Types.OTHER)
        .param(
            "entry", filter.eventType() == null ? null : filter.eventType().name(), Types.VARCHAR)
        .param("from", timestamp(filter.from()), Types.TIMESTAMP_WITH_TIMEZONE)
        .param("to", timestamp(filter.to()), Types.TIMESTAMP_WITH_TIMEZONE);
  }

  private String text(ResultSet row, int index) throws SQLException {
    var value = row.getBigDecimal(index);
    return value == null ? null : value.toBigIntegerExact().toString();
  }

  private Instant instant(ResultSet row, int index) throws SQLException {
    var value = row.getObject(index, OffsetDateTime.class);
    return value == null ? null : value.toInstant();
  }

  private OffsetDateTime timestamp(Instant value) {
    return value == null ? null : value.atOffset(ZoneOffset.UTC);
  }

  public record Security(boolean open, int feeRateBps) {}

  public record Order(
      UUID id,
      UUID securityId,
      UUID accountId,
      UUID institutionId,
      String side,
      String status,
      BigDecimal limit,
      BigInteger remaining,
      boolean eligible) {}

  public record Reservation(UUID id, BigDecimal available) {}
}
