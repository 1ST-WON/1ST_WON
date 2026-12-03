package com.woncoin.broker.trading;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.broker.trading.service.ExecutionService;
import com.woncoin.common.security.JwtTokenProvider;
import java.math.BigInteger;
import java.nio.file.Files;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@Transactional
class ExecutionIntegrationTest extends IntegrationTestSupport {
  private static final UUID SECURITY = UUID.fromString("92000000-0000-4000-8000-000000000010");
  private static final UUID SELLER = UUID.fromString("92000000-0000-4000-8000-000000000006");
  private static final UUID BUYER = UUID.fromString("92000000-0000-4000-8000-000000000020");

  @Autowired JdbcTemplate jdbc;
  @Autowired MockMvc mvc;
  @Autowired JwtTokenProvider tokens;
  @Autowired ExecutionService service;

  @Test
  void 직원이_체결을_한_번_접수하고_상태와_확정_권리를_조회한다() throws Exception {
    // given
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    jdbc.update(
        "UPDATE broker.securities SET lifecycle_status='ISSUED',trading_status='OPEN' WHERE id=?",
        SECURITY);
    jdbc.update(
        "UPDATE broker.securities_accounts SET status='ACTIVE',trading_enabled=true WHERE id=?",
        SELLER);
    jdbc.update(
        """
        INSERT INTO broker.securities_accounts(id,investor_id,institution_id,status,trading_enabled)
        SELECT ?,investor_id,institution_id,'ACTIVE',true FROM broker.securities_accounts WHERE id=?
        """,
        BUYER,
        SELLER);
    UUID buy = order(BUYER, "BUY", "CASH", 0, 5000);
    UUID sell = order(SELLER, "SELL", "SECURITY", 5, 0);
    jdbc.update(
        "INSERT INTO broker.positions (account_id,security_id,confirmed_quantity,reserved_quantity) VALUES (?,?,5,5)",
        SELLER,
        SECURITY);
    UUID operation =
        jdbc.queryForObject(
            """
            INSERT INTO broker.chain_operations(security_id,operation_type,business_id,work_key,payload_hash,chain_id)
            VALUES (?,'INITIAL_ISSUANCE',gen_random_uuid(),'0x'||repeat('a',64),'0x'||repeat('b',64),11155111)
            RETURNING id
            """,
            UUID.class,
            SECURITY);
    jdbc.update(
        """
        INSERT INTO broker.rights_ledger_entries
          (account_id,security_id,operation_id,tx_hash,log_index,signed_quantity,ledger_version,entry_type)
        VALUES (?,?,?,'0x'||repeat('c',64),0,5,1,'ISSUE')
        """,
        SELLER,
        SECURITY,
        operation);
    Long staff =
        jdbc.queryForObject(
            "INSERT INTO broker.users(login_id,role,status) VALUES ('execution-test','STAFF','ACTIVE') RETURNING id",
            Long.class);
    String authorization = "Bearer " + tokens.issue(staff, "STAFF").value();
    String input =
        """
        {"tradeId":"T1","securityId":"%s","buyOrderId":"%s","sellOrderId":"%s",
         "quantity":"3","price":"900","executedAt":"2026-12-02T00:00:00Z"}
        """
            .formatted(SECURITY, buy, sell);

    // when
    mvc.perform(post("/api/v1/executions").contentType(MediaType.APPLICATION_JSON).content(input))
        .andExpect(status().isUnauthorized());
    mvc.perform(
            post("/api/v1/executions")
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .header("Idempotency-Key", "first")
                .contentType(MediaType.APPLICATION_JSON)
                .content(input))
        .andExpect(status().isAccepted())
        .andExpect(header().string(HttpHeaders.LOCATION, "/api/v1/executions/T1"))
        .andExpect(jsonPath("$.cashStatus").value("RESERVED"));
    mvc.perform(
            post("/api/v1/executions")
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .header("Idempotency-Key", "duplicate")
                .contentType(MediaType.APPLICATION_JSON)
                .content(input))
        .andExpect(status().isAccepted());

    // then
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.executions WHERE trade_id='T1'", Long.class))
        .isEqualTo(1);
    assertThat(
            jdbc.queryForList(
                """
                SELECT concat(reserved_quantity,':',reserved_amount) FROM broker.execution_reservations r
                JOIN broker.executions e ON e.id=r.execution_id WHERE e.trade_id='T1'
                """,
                String.class))
        .containsExactlyInAnyOrder("3:0", "0:2705");
    mvc.perform(get("/api/v1/executions/T1").header(HttpHeaders.AUTHORIZATION, authorization))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.ledgerStatus").value("PENDING"));
    mvc.perform(
            get("/api/v1/securities/{id}/positions", SECURITY)
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .param("accountId", SELLER.toString()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].confirmedQuantity").value("5"))
        .andExpect(jsonPath("$.items[0].reservedQuantity").value("5"));
    mvc.perform(
            get("/api/v1/securities/{id}/rights-events", SECURITY)
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .param("eventType", "ISSUE"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].signedQuantityDelta").value("5"));
    var reserved = service.requireReserved("T1");
    assertThat(reserved.quantity()).isEqualTo(BigInteger.valueOf(3));
    assertThat(reserved.sellerAccountId()).isEqualTo(SELLER);
    assertThat(reserved.buyerAccountId()).isEqualTo(BUYER);
    mvc.perform(
            post("/api/v1/executions")
                .header(HttpHeaders.AUTHORIZATION, authorization)
                .header("Idempotency-Key", "conflict")
                .contentType(MediaType.APPLICATION_JSON)
                .content(input.replace("\"quantity\":\"3\"", "\"quantity\":\"2\"")))
        .andExpect(status().isConflict());
  }

  private UUID order(UUID account, String side, String asset, int quantity, int amount) {
    UUID id =
        jdbc.queryForObject(
            """
            INSERT INTO broker.trade_orders(account_id,security_id,side,quantity,limit_price,status)
            VALUES (?,?,?,5,900,'OPEN') RETURNING id
            """,
            UUID.class,
            account,
            SECURITY,
            side);
    jdbc.update(
        """
        INSERT INTO broker.order_reservations(order_id,asset_type,reserved_quantity,reserved_amount)
        VALUES (?,?,?,?)
        """,
        id,
        asset,
        quantity,
        amount);
    return id;
  }
}
