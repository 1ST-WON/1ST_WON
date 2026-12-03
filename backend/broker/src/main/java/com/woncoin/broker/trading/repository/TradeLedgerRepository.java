package com.woncoin.broker.trading.repository;

import com.woncoin.broker.blockchain.service.SettlementOperations.ConfirmedTransfer;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class TradeLedgerRepository {
  private static final String VERSION =
      """
      SELECT GREATEST(s.ledger_version,
          COALESCE((SELECT MAX(p.ledger_version) FROM broker.positions p WHERE p.security_id=s.id),0),
          COALESCE((SELECT MAX(r.ledger_version) FROM broker.rights_ledger_entries r WHERE r.security_id=s.id),0),
          COALESCE((SELECT MAX(l.ledger_version) FROM broker.ledger_snapshots l WHERE l.security_id=s.id),0))
      FROM broker.securities s WHERE s.id=?
      """;
  private final JdbcClient jdbc;

  public Optional<Trade> lockTrade(String tradeId, ConfirmedTransfer proof) {
    return jdbc.sql(
            """
            SELECT e.id,e.security_id,b.account_id,s.account_id,c.id,e.quantity,
                   c.gross_amount,c.buy_fee,c.sell_fee,c.status,e.status
            FROM broker.executions e
            JOIN broker.chain_operations o ON o.business_id=e.id AND o.security_id=e.security_id
                 AND o.operation_type='EXECUTION'
            JOIN broker.trade_orders b ON b.id=e.buy_order_id AND b.side='BUY'
            JOIN broker.trade_orders s ON s.id=e.sell_order_id AND s.side='SELL'
            JOIN broker.cash_settlements c ON c.execution_id=e.id
            WHERE e.trade_id=? AND o.id=? FOR UPDATE OF e,c
            """)
        .params(tradeId, proof.operationId())
        .query((r, i) ->
            new Trade(
                r.getObject(1, UUID.class),
                r.getObject(2, UUID.class),
                r.getObject(3, UUID.class),
                r.getObject(4, UUID.class),
                r.getObject(5, UUID.class),
                r.getBigDecimal(6).toBigIntegerExact(),
                r.getBigDecimal(7),
                r.getBigDecimal(8),
                r.getBigDecimal(9),
                r.getString(10),
                r.getString(11)))
        .optional();
  }

  public long lockVersion(UUID security) {
    return jdbc.sql(VERSION + " FOR UPDATE OF s").param(security).query(Long.class).single();
  }

  public long version(UUID security) {
    return jdbc.sql(VERSION).param(security).query(Long.class).single();
  }

  public List<Holder> holders(UUID security, UUID seller, UUID buyer, OffsetDateTime at) {
    return jdbc.sql(
            """
            WITH accounts AS (
                SELECT account_id FROM broker.positions WHERE security_id=:security AND confirmed_quantity>0
                UNION SELECT CAST(:seller AS uuid) UNION SELECT CAST(:buyer AS uuid)
            )
            SELECT a.account_id,COALESCE(p.confirmed_quantity,0),w.id,w.wallet_address
            FROM accounts a
            LEFT JOIN broker.positions p ON p.account_id=a.account_id AND p.security_id=:security
            LEFT JOIN broker.wallet_bindings w ON w.account_id=a.account_id AND w.chain_id=11155111
                AND w.valid_from<=:at AND (w.valid_to IS NULL OR w.valid_to>:at)
            ORDER BY a.account_id
            """)
        .param("security", security)
        .param("seller", seller)
        .param("buyer", buyer)
        .param("at", at)
        .query((r, i) ->
            new Holder(
                r.getObject(1, UUID.class),
                r.getBigDecimal(2).toBigIntegerExact(),
                r.getObject(3, UUID.class),
                r.getString(4)))
        .list();
  }

  public BigInteger cumulativeBurned(UUID security) {
    return jdbc.sql(
            """
            SELECT COALESCE(-SUM(signed_quantity),0) FROM broker.rights_ledger_entries
            WHERE security_id=? AND entry_type='BURN'
            """)
        .param(security)
        .query(BigDecimal.class)
        .single()
        .toBigIntegerExact();
  }

  public long advanceVersion(UUID security, long previousVersion) {
    return jdbc.sql(
            "UPDATE broker.securities SET ledger_version=?+1 WHERE id=? RETURNING ledger_version")
        .params(previousVersion, security)
        .query(Long.class)
        .single();
  }

  public boolean snapshotMatches(UUID snapshot, UUID security, boolean afterApply) {
    String quantity = afterApply ? "s.chain_quantity" : "s.ledger_quantity";
    return jdbc.sql(
            """
            SELECT NOT EXISTS (
                SELECT 1 FROM
                  (SELECT * FROM broker.snapshot_balances WHERE snapshot_id=?) s
                  FULL JOIN (SELECT * FROM broker.positions WHERE security_id=?) p USING (account_id)
                WHERE COALESCE(%s,0) <> COALESCE(p.confirmed_quantity,0)
            )
            """
                .formatted(quantity))
        .params(snapshot, security)
        .query(Boolean.class)
        .single();
  }

  public boolean snapshotBasisMatches(
      UUID snapshot, UUID security, String blockHash, long version) {
    return jdbc.sql(
            """
            SELECT EXISTS (SELECT 1 FROM broker.ledger_snapshots
                WHERE id=? AND security_id=? AND block_hash=? AND ledger_version=?)
            """)
        .params(snapshot, security, blockHash, version)
        .query(Boolean.class)
        .single();
  }

  public boolean reservationsMatch(Trade trade) {
    jdbc.sql(
            """
            SELECT r.id FROM broker.order_reservations r
            WHERE EXISTS (SELECT 1 FROM broker.execution_reservations er
                WHERE er.reservation_id=r.id AND er.execution_id=? AND er.status='RESERVED')
            ORDER BY r.id FOR UPDATE
            """)
        .param(trade.executionId())
        .query(UUID.class)
        .list();
    return jdbc.sql(
            """
            SELECT COUNT(*) > 0 AND COALESCE(SUM(er.reserved_quantity) FILTER (
                  WHERE r.asset_type='SECURITY' AND o.side='SELL' AND o.account_id=:seller),0)=:quantity
              AND COALESCE(SUM(er.reserved_amount) FILTER (
                  WHERE r.asset_type='CASH' AND o.side='BUY' AND o.account_id=:buyer),0)=:cash
              AND bool_and(r.status IN ('RESERVED','PARTIALLY_CONSUMED')
                  AND ((o.id=e.buy_order_id AND r.asset_type='CASH')
                       OR (o.id=e.sell_order_id AND r.asset_type='SECURITY'))
                  AND r.reserved_quantity>=er.reserved_quantity AND r.reserved_amount>=er.reserved_amount)
            FROM broker.execution_reservations er
            JOIN broker.order_reservations r ON r.id=er.reservation_id
            JOIN broker.trade_orders o ON o.id=r.order_id
            JOIN broker.executions e ON e.id=er.execution_id
            WHERE er.execution_id=:execution AND er.status='RESERVED'
            """)
        .param("seller", trade.seller())
        .param("buyer", trade.buyer())
        .param("quantity", trade.quantity())
        .param("cash", trade.gross().add(trade.buyFee()))
        .param("execution", trade.executionId())
        .query(Boolean.class)
        .single();
  }

  public boolean moveCash(Trade trade) {
    jdbc.sql("INSERT INTO broker.cash_balances(account_id) VALUES (?) ON CONFLICT DO NOTHING")
        .param(trade.seller())
        .update();
    jdbc.sql(
            "SELECT account_id FROM broker.cash_balances WHERE account_id IN (?,?) ORDER BY account_id FOR UPDATE")
        .params(trade.buyer(), trade.seller())
        .query(UUID.class)
        .list();
    BigDecimal debit = trade.gross().add(trade.buyFee());
    int buyer =
        jdbc.sql(
                """
                UPDATE broker.cash_balances SET confirmed_amount=confirmed_amount-:debit,
                    reserved_amount=reserved_amount-:debit,version=version+1
                WHERE account_id=:account AND reserved_amount>=:debit
                """)
            .param("debit", debit)
            .param("account", trade.buyer())
            .update();
    if (buyer != 1) {
      return false;
    }
    jdbc.sql(
            "UPDATE broker.cash_balances SET confirmed_amount=confirmed_amount+?,version=version+1 WHERE account_id=?")
        .params(trade.gross().subtract(trade.sellFee()), trade.seller())
        .update();
    cashEntry(trade, trade.buyer(), "BUY", trade.gross().negate());
    cashEntry(trade, trade.seller(), "SELL", trade.gross());
    cashEntry(trade, trade.buyer(), "FEE", trade.buyFee().negate());
    cashEntry(trade, trade.seller(), "FEE", trade.sellFee().negate());
    return true;
  }

  public boolean moveRights(Trade trade, ConfirmedTransfer evidence, long version) {
    int seller =
        jdbc.sql(
                """
                UPDATE broker.positions SET confirmed_quantity=confirmed_quantity-:quantity,
                    reserved_quantity=reserved_quantity-:quantity,ledger_version=:version
                WHERE account_id=:account AND security_id=:security AND reserved_quantity>=:quantity
                """)
            .param("quantity", trade.quantity())
            .param("version", version)
            .param("account", trade.seller())
            .param("security", trade.securityId())
            .update();
    if (seller != 1) {
      return false;
    }
    jdbc.sql(
            """
            INSERT INTO broker.positions(account_id,security_id,confirmed_quantity,ledger_version)
            VALUES (?,?,?,?)
            ON CONFLICT (account_id,security_id) DO UPDATE SET
                confirmed_quantity=positions.confirmed_quantity+EXCLUDED.confirmed_quantity,
                ledger_version=EXCLUDED.ledger_version
            """)
        .params(trade.buyer(), trade.securityId(), trade.quantity(), version)
        .update();
    rightsEntry(trade, evidence, trade.seller(), trade.quantity().negate(), version, "SELL");
    rightsEntry(trade, evidence, trade.buyer(), trade.quantity(), version, "BUY");
    return true;
  }

  public boolean complete(Trade trade, UUID operation) {
    jdbc.sql(
            """
            WITH consumed AS (
                SELECT reservation_id,SUM(reserved_quantity) AS quantity,SUM(reserved_amount) AS amount
                FROM broker.execution_reservations WHERE execution_id=? AND status='RESERVED'
                GROUP BY reservation_id
            )
            UPDATE broker.order_reservations r
            SET reserved_quantity=r.reserved_quantity-c.quantity,reserved_amount=r.reserved_amount-c.amount,
                status=CASE WHEN r.reserved_quantity=c.quantity AND r.reserved_amount=c.amount
                       THEN 'CONSUMED' ELSE 'PARTIALLY_CONSUMED' END
            FROM consumed c WHERE r.id=c.reservation_id
            """)
        .param(trade.executionId())
        .update();
    jdbc.sql(
            "UPDATE broker.execution_reservations SET status='CONSUMED' WHERE execution_id=? AND status='RESERVED'")
        .param(trade.executionId())
        .update();
    if (!releaseFilledOrderRemainders(trade)) {
      return false;
    }
    jdbc.sql("UPDATE broker.cash_settlements SET status='SETTLED',settled_at=now() WHERE id=?")
        .param(trade.cashId())
        .update();
    jdbc.sql(
            "UPDATE broker.executions SET status='COMPLETED',failure_code=NULL,completed_at=now() WHERE id=?")
        .param(trade.executionId())
        .update();
    jdbc.sql(
            """
            UPDATE broker.chain_operations SET status='COMPLETED',phase='RECONCILE',
                failure_code=NULL,completed_at=now(),updated_at=now() WHERE id=?
            """)
        .param(operation)
        .update();
    return true;
  }

  private boolean releaseFilledOrderRemainders(Trade trade) {
    var released =
        jdbc.sql(
                """
                WITH remaining AS (
                    SELECT r.id,o.account_id,r.reserved_amount,r.reserved_quantity
                    FROM broker.executions e
                    JOIN broker.trade_orders o ON o.id IN (e.buy_order_id,e.sell_order_id)
                    JOIN broker.order_reservations r ON r.order_id=o.id
                    WHERE e.id=? AND o.status='FILLED'
                      AND r.status IN ('RESERVED','PARTIALLY_CONSUMED')
                      AND NOT EXISTS (
                          SELECT 1 FROM broker.execution_reservations pending
                          JOIN broker.order_reservations source ON source.id=pending.reservation_id
                          WHERE source.order_id=o.id AND pending.status='RESERVED')
                ), released AS (
                    UPDATE broker.order_reservations r
                    SET reserved_amount=0,reserved_quantity=0,status='RELEASED'
                    FROM remaining WHERE r.id=remaining.id
                    RETURNING remaining.account_id,remaining.reserved_amount,remaining.reserved_quantity
                )
                SELECT account_id,SUM(reserved_amount),SUM(reserved_quantity)
                FROM released GROUP BY account_id
                """)
            .param(trade.executionId())
            .query((row, index) ->
                new Released(
                    row.getObject(1, UUID.class), row.getBigDecimal(2), row.getBigDecimal(3)))
            .list();
    for (Released remainder : released) {
      if (remainder.cash().signum() > 0
          && jdbc.sql(
                      """
                      UPDATE broker.cash_balances SET reserved_amount=reserved_amount-:released,version=version+1
                      WHERE account_id=:account AND reserved_amount>=:released
                      """)
                  .param("released", remainder.cash())
                  .param("account", remainder.accountId())
                  .update()
              != 1) {
        return false;
      }
      if (remainder.quantity().signum() > 0
          && jdbc.sql(
                      """
                      UPDATE broker.positions SET reserved_quantity=reserved_quantity-:released
                      WHERE account_id=:account AND security_id=:security AND reserved_quantity>=:released
                      """)
                  .param("released", remainder.quantity())
                  .param("account", remainder.accountId())
                  .param("security", trade.securityId())
                  .update()
              != 1) {
        return false;
      }
    }
    return true;
  }

  private record Released(UUID accountId, BigDecimal cash, BigDecimal quantity) {}

  private void cashEntry(Trade trade, UUID account, String type, BigDecimal amount) {
    if (amount.signum() != 0) {
      jdbc.sql(
              """
              INSERT INTO broker.cash_ledger_entries
                  (account_id,cash_settlement_id,source_type,source_id,entry_type,signed_amount)
              VALUES (?,?,'EXECUTION',?,?,?)
              """)
          .params(account, trade.cashId(), trade.executionId(), type, amount)
          .update();
    }
  }

  private void rightsEntry(
      Trade trade,
      ConfirmedTransfer evidence,
      UUID account,
      BigInteger quantity,
      long version,
      String type) {
    jdbc.sql(
            """
            INSERT INTO broker.rights_ledger_entries
                (account_id,security_id,operation_id,tx_hash,log_index,signed_quantity,ledger_version,entry_type)
            VALUES (?,?,?,?,?,?,?,?)
            """)
        .params(
            account,
            trade.securityId(),
            evidence.operationId(),
            evidence.txHash(),
            evidence.logIndex(),
            quantity,
            version,
            type)
        .update();
  }

  public record Trade(
      UUID executionId,
      UUID securityId,
      UUID buyer,
      UUID seller,
      UUID cashId,
      BigInteger quantity,
      BigDecimal gross,
      BigDecimal buyFee,
      BigDecimal sellFee,
      String cashStatus,
      String executionStatus) {}

  public record Holder(UUID accountId, BigInteger quantity, UUID bindingId, String address) {}
}
