package com.woncoin.broker.auth.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.woncoin.common.support.PostgresIntegrationSupport;
import java.nio.file.Files;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Savepoint;
import java.sql.Statement;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class BrokerDomainMigrationTest extends PostgresIntegrationSupport {

  private static final String ACCOUNT = "'92000000-0000-4000-8000-000000000006'";
  private static final String SECURITY = "'92000000-0000-4000-8000-000000000010'";
  private static final String MAX_UINT256 =
      "115792089237316195423570985008687907853269984665640564039457584007913129639935";
  private Connection connection;
  private Statement sql;

  @BeforeEach
  void openTransaction() throws Exception {
    connection = DriverManager.getConnection(jdbcUrl(), BROKER_USER, BROKER_PASSWORD);
    connection.setAutoCommit(false);
    sql = connection.createStatement();
    sql.execute(Files.readString(INFRA_DIR.resolve("seed/local/broker_demo.sql")));
  }

  @AfterEach
  void rollBack() throws SQLException {
    try (Connection activeConnection = connection;
        Statement activeStatement = sql) {
      activeConnection.rollback();
    }
  }

  @Test
  void 신규_스냅샷은_생성시각을_기록하고_커서는_양수_체인만_허용한다() throws SQLException {
    String snapshot =
        "INSERT INTO broker.ledger_snapshots (security_id,block_hash,block_number,ledger_version,total_supply";
    String values = ") VALUES (" + SECURITY + ",'0x'||repeat('a',64),0,0,0";
    assertThat(scalar(snapshot + values + ") RETURNING created_at IS NOT NULL")).isEqualTo("t");
    rejects(snapshot + ",created_at" + values + ",NULL)", "23514");

    String cursor =
        "INSERT INTO broker.chain_poll_cursors (stream,last_processed_block,block_hash,chain_id)"
            + " VALUES ('snapshot-test',0,'0x'||repeat('a',64),";
    rejects(cursor + "0)", "23514");
    rejects(cursor + "-1)", "23514");
    assertThat(sql.executeUpdate(cursor + "11155111)")).isEqualTo(1);
  }

  @Test
  void 확정_잔고_범위와_uint256_최댓값을_검증한다() throws SQLException {
    // given
    String insert =
        "INSERT INTO broker.positions (account_id, security_id, confirmed_quantity, reserved_quantity) VALUES ("
            + ACCOUNT
            + ", "
            + SECURITY
            + ", ";
    // when
    rejects(insert + "-1, 0)", "23514");
    rejects(insert + MAX_UINT256 + " + 1, 0)", "23514");
    rejects(insert + "1, 2)", "23514");
    // then
    assertThat(sql.executeUpdate(insert + MAX_UINT256 + ", " + MAX_UINT256 + ")")).isEqualTo(1);
  }

  @Test
  void 부분체결을_허용하고_같은_체결의_중복_접수를_차단한다() throws SQLException {
    // given
    String order =
        "INSERT INTO broker.trade_orders (account_id, security_id, side, quantity, limit_price) VALUES ("
            + ACCOUNT
            + ", "
            + SECURITY
            + ", ";
    String buy = scalar(order + "'BUY', 3, 10000) RETURNING id");
    String sell = scalar(order + "'SELL', 3, 10000) RETURNING id");
    String execution =
        "INSERT INTO broker.executions (buy_order_id, sell_order_id, security_id, quantity, price, executed_at, trade_id) VALUES ('"
            + buy
            + "', '"
            + sell
            + "', "
            + SECURITY
            + ", 1, 10000, now(), ";
    // when
    sql.executeUpdate(execution + "'partial-1')");
    sql.executeUpdate(execution + "'partial-2')");
    // then
    rejects(execution + "'partial-1')", "23505");
    assertThat(scalar("SELECT count(*) FROM broker.executions WHERE buy_order_id='" + buy + "'"))
        .isEqualTo("2");
  }

  @Test
  void 서명_해시와_이벤트는_유일하고_같은_nonce의_교체_시도는_보존한다() throws SQLException {
    // given
    String operation =
        scalar(
            "INSERT INTO broker.chain_operations (security_id,operation_type,business_id,work_key,payload_hash,chain_id,updated_at) VALUES ("
                + SECURITY
                + ", 'EXECUTION', gen_random_uuid(), '0x'||repeat('1',64), '0x'||repeat('2',64), 11155111, now()) RETURNING id");
    String step =
        scalar(
            "INSERT INTO broker.chain_operation_steps (operation_id,step_type,sequence) VALUES ('"
                + operation
                + "', 'TRANSFER', 1) RETURNING id");
    String attempt =
        "INSERT INTO broker.chain_attempts (operation_id,step_id,chain_id,signer_address,nonce,submission_status,signed_at,tx_hash) VALUES ('"
            + operation
            + "','"
            + step
            + "',11155111,'0x'||repeat('a',40),7,'SIGNED',now(),";
    String firstHash = "'0x'||repeat('3',64)";
    // when
    rejects(attempt + "NULL)", "23514");
    String first = scalar(attempt + firstHash + ") RETURNING id");
    rejects(attempt + firstHash + ")", "23505");
    sql.executeUpdate(attempt + "'0x'||repeat('4',64))");
    String event =
        "INSERT INTO broker.chain_events (attempt_id,chain_id,tx_hash,log_index,emitter_address,event_signature,block_hash,block_number,decoded_payload) VALUES ('"
            + first
            + "',11155111,"
            + firstHash
            + ",0,'0x'||repeat('b',40),'TradeSettled','0x'||repeat('c',64),1,'{}')";
    sql.executeUpdate(event);
    // then
    rejects(event, "23505");
    assertThat(scalar("SELECT count(*) FROM broker.chain_attempts WHERE step_id='" + step + "'"))
        .isEqualTo("2");
  }

  @Test
  void 증권사_실행_계정의_타서비스_접근과_원장_변조를_거부한다() throws SQLException {
    // given
    String select = "SELECT id FROM issuer.users";
    // when
    rejects(select, "42501");
    rejects("SELECT id FROM mts.users", "42501");
    rejects("CREATE TABLE broker.forbidden (id int)", "42501");
    // then
    rejects("UPDATE broker.rights_ledger_entries SET signed_quantity=1", "42501");
    rejects("DELETE FROM broker.cash_ledger_entries", "42501");
  }

  @Test
  void 한_종목의_최초_발행과_최종_소각은_각각_한_건이다() throws SQLException {
    // given
    String run =
        scalar(
            """
            INSERT INTO broker.allocation_runs (offering_id)
            VALUES ('92000000-0000-4000-8000-000000000009') RETURNING id
            """);
    String reconciliation =
        scalar(
            "INSERT INTO broker.payment_reconciliation_runs (allocation_run_id) VALUES ('"
                + run
                + "') RETURNING id");
    String registration =
        "INSERT INTO broker.electronic_registrations (allocation_run_id,payment_reconciliation_id) VALUES ('"
            + run
            + "','"
            + reconciliation
            + "') RETURNING id";
    String first = scalar(registration);
    String second = scalar(registration);
    String issue =
        "INSERT INTO broker.initial_issuances (security_id,allocation_run_id,approved_total,registration_id) VALUES ("
            + SECURITY
            + ",'"
            + run
            + "',10000,";
    String closeout = "INSERT INTO broker.closeouts (security_id) VALUES (" + SECURITY + ")";
    // when
    sql.executeUpdate(issue + "'" + first + "')");
    sql.executeUpdate(closeout);
    // then
    rejects(issue + "'" + second + "')", "23505");
    rejects(closeout, "23505");
  }

  @Test
  void 같은_서비스_주체와_경로의_멱등_키는_한_번만_저장한다() throws SQLException {
    // given
    String request =
        "INSERT INTO broker.idempotency_records (actor_id,route,key,request_hash) VALUES ('staff-test','/orders','repeat','0x'||repeat('1',64))";
    String event =
        "INSERT INTO broker.integration_outboxes (event_type,aggregate_id,payload) VALUES ('ReviewReceived','review-test','{}') RETURNING id";
    // when
    sql.executeUpdate(request);
    String id = scalar(event);
    // then
    rejects(request, "23505");
    rejects(
        "UPDATE broker.integration_outboxes SET status='DELIVERED' WHERE id='" + id + "'", "23514");
    assertThat(
            sql.executeUpdate(
                "UPDATE broker.integration_outboxes SET status='DELIVERED', delivered_at=now() WHERE id='"
                    + id
                    + "'"))
        .isEqualTo(1);
  }

  @Test
  void 기재별_정정과_단계_이벤트와_회차별_보류_이력을_보존한다() throws Exception {
    try (var script = getClass().getResourceAsStream("/db/policy_history.sql")) {
      sql.execute(new String(script.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8));
    }
  }

  @Test
  void 배정_전에도_수납액_이내에서만_부분_환불한다() throws SQLException {
    // given
    String receipt =
        scalar(
            """
            WITH ack AS (
              INSERT INTO broker.disclosure_acks (account_id, offering_id, disclosure_version)
              VALUES ('92000000-0000-4000-8000-000000000006',
                      '92000000-0000-4000-8000-000000000009', 0)
              RETURNING id, account_id, offering_id
            ), subscription AS (
              INSERT INTO broker.subscriptions
                (account_id, offering_id, acknowledgment_id, quantity, required_margin)
              SELECT account_id, offering_id, id, 1, 100 FROM ack RETURNING id
            )
            INSERT INTO broker.margin_receipts
              (subscription_id, receipt_reference, received_amount, received_at)
            SELECT id, 'receipt-1', 100, now() FROM subscription RETURNING id
            """);
    String refund =
        "INSERT INTO broker.margin_refunds (receipt_id, refunded_at, refund_reference, amount)"
            + " VALUES ('"
            + receipt
            + "', now(), ";
    // when
    sql.executeUpdate(refund + "'refund-1', 40)");
    rejects(refund + "'refund-1', 40)", "23505");
    rejects(refund + "'refund-2', 61)", "23514");
    sql.executeUpdate(refund + "'refund-2', 60)");
    // then
    assertThat(
            scalar("SELECT refunded_amount FROM broker.margin_receipts WHERE id='" + receipt + "'"))
        .isEqualTo("100");
  }

  @Test
  void 배포_검증_입력을_작업과_등록_행에_연결하고_설정_해시를_순서대로_보존한다() throws SQLException {
    // given
    String operation =
        scalar(
            """
            WITH registration AS (
              INSERT INTO broker.contract_registrations
                (security_id, chain_id, contract_type, contract_address, abi_version)
              VALUES (%s, 11155111, 'TOKEN', '0x' || repeat('1', 40), '4.1.3')
              RETURNING id, security_id, chain_id
            )
            INSERT INTO broker.chain_operations
              (security_id, operation_type, business_id, work_key, payload_hash, chain_id)
            SELECT security_id, 'REGISTRATION', id, '0x' || repeat('2', 64),
                   '0x' || repeat('3', 64), chain_id FROM registration
            RETURNING id
            """
                .formatted(SECURITY));
    String insert =
        """
        INSERT INTO broker.chain_registration_requests
          (operation_id, registration_id, factory_salt, token_address, contract_addresses,
           creation_tx_hash, setup_tx_hashes)
        SELECT id, business_id, 'test-salt', '0x' || repeat('1', 40),
               jsonb_build_object('identityRegistry', '0x' || repeat('4', 40)),
               '0x' || repeat('5', 64), %s
        FROM broker.chain_operations WHERE id = '%s'
        """;
    String setup = "jsonb_build_array('0x' || repeat('6', 64), '0x' || repeat('7', 64))";
    // when
    rejects(insert.formatted("'[123]'::jsonb", operation), "23514");
    rejects(insert.formatted("'[null]'::jsonb", operation), "23514");
    rejects(insert.formatted("'[\"not-a-hash\"]'::jsonb", operation), "23514");
    rejects(
        insert
            .formatted(setup, operation)
            .replace(
                "'identityRegistry', '0x' || repeat('4', 40)",
                "'identityRegistry', 'invalid-address'"),
        "23514");
    sql.executeUpdate(insert.formatted(setup, operation));
    // then
    assertThat(
            scalar(
                """
                SELECT concat_ws(',', r.factory_salt, r.creation_tx_hash,
                    r.setup_tx_hashes ->> 0, r.setup_tx_hashes ->> 1)
                FROM broker.chain_registration_requests r
                JOIN broker.chain_operations o ON o.id = r.operation_id
                JOIN broker.contract_registrations c ON c.id = r.registration_id
                WHERE o.id = '%s' AND c.id = o.business_id AND c.status = 'PENDING'
                """
                    .formatted(operation)))
        .isEqualTo(
            "test-salt,0x" + "5".repeat(64) + ",0x" + "6".repeat(64) + ",0x" + "7".repeat(64));
    rejects(insert.formatted(setup, operation), "23505");
    rejects("UPDATE broker.chain_registration_requests SET factory_salt = 'other'", "42501");
  }

  private String scalar(String query) throws SQLException {
    try (var rows = sql.executeQuery(query)) {
      assertThat(rows.next()).isTrue();
      return rows.getString(1);
    }
  }

  private void rejects(String query, String sqlState) throws SQLException {
    Savepoint checkpoint = connection.setSavepoint();
    SQLException failure = assertThrows(SQLException.class, () -> sql.execute(query));
    connection.rollback(checkpoint);
    assertThat(failure.getSQLState()).isEqualTo(sqlState);
  }
}
