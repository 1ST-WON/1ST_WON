package com.woncoin.broker.trading;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.broker.trading.dto.ExecutionApi.Request;
import com.woncoin.broker.trading.dto.OrderApi.Cancel;
import com.woncoin.broker.trading.dto.OrderApi.Create;
import com.woncoin.broker.trading.dto.OrderApi.OrderStatus;
import com.woncoin.broker.trading.dto.OrderApi.Side;
import com.woncoin.broker.trading.service.ExecutionService;
import com.woncoin.broker.trading.service.OrderService;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.security.JwtTokenProvider;
import java.nio.file.Files;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@Transactional
@TestPropertySource(
    properties = "MTS_BROKER_SERVICE_TOKEN=mts-test-service-token-for-local-http-only")
class OrderIntegrationTest extends IntegrationTestSupport {
  private static final String INTERNAL = "/api/v1/internal/mts/executions";
  private static final String MTS_TOKEN = "Bearer mts-test-service-token-for-local-http-only";
  private static final UUID SECURITY = UUID.fromString("92000000-0000-4000-8000-000000000010");
  private static final UUID SELLER = UUID.fromString("92000000-0000-4000-8000-000000000006");
  private static final UUID BUYER = UUID.fromString("92000000-0000-4000-8000-000000000020");
  @Autowired JdbcTemplate jdbc;
  @Autowired OrderService orders;
  @Autowired ExecutionService executions;
  @Autowired JwtTokenProvider tokens;
  @Autowired MockMvc mvc;

  @Test
  void 체결은_매수자와_매도자만_조회하고_본인_주문으로만_필터링한다() throws Exception {
    // given
    long staff = seed();
    var sell = orders.create(117, "sell", new Create(SELLER, SECURITY, Side.SELL, "4", "900"));
    var buy = orders.create(118, "buy", new Create(BUYER, SECURITY, Side.BUY, "4", "900"));
    executions.accept(
        Long.toString(staff),
        "match",
        new Request(
            "MTS-TRADE",
            SECURITY,
            buy.orderId(),
            sell.orderId(),
            "3",
            "900",
            Instant.parse("2026-12-03T00:00:00Z")));

    // when
    var seller =
        mvc.perform(
            get(INTERNAL)
                .header(HttpHeaders.AUTHORIZATION, MTS_TOKEN)
                .header("X-Mts-User-Id", "117")
                .param("orderId", sell.orderId().toString())
                .param("securityId", SECURITY.toString())
                .param("status", "PENDING"));
    var buyer =
        mvc.perform(
            get(INTERNAL + "/{tradeId}", "MTS-TRADE")
                .header(HttpHeaders.AUTHORIZATION, MTS_TOKEN)
                .header("X-Mts-User-Id", "118"));
    var counterparty =
        mvc.perform(
            get(INTERNAL)
                .header(HttpHeaders.AUTHORIZATION, MTS_TOKEN)
                .header("X-Mts-User-Id", "117")
                .param("orderId", buy.orderId().toString()));
    var foreign =
        mvc.perform(
            get(INTERNAL + "/{tradeId}", "MTS-TRADE")
                .header(HttpHeaders.AUTHORIZATION, MTS_TOKEN)
                .header("X-Mts-User-Id", "119"));

    // then
    seller
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalCount").value(1))
        .andExpect(jsonPath("$.items[0].tradeId").value("MTS-TRADE"))
        .andExpect(jsonPath("$.items[0].quantity").value("3"));
    buyer
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.price").value("900"))
        .andExpect(jsonPath("$.cashStatus").value("RESERVED"))
        .andExpect(jsonPath("$.rightsTransferStatus").value("PENDING"))
        .andExpect(jsonPath("$.ledgerStatus").value("PENDING"));
    counterparty.andExpect(status().isOk()).andExpect(jsonPath("$.totalCount").value(0));
    foreign.andExpect(status().isNotFound());
  }

  @Test
  void 부분체결_후_미체결_예약만_해제하고_직원이_주문을_조회한다() throws Exception {
    // given
    long staff = seed();
    var sellInput = new Create(SELLER, SECURITY, Side.SELL, "10", "900");
    var sell = orders.create(117, "sell", sellInput);
    var buy = orders.create(118, "buy", new Create(BUYER, SECURITY, Side.BUY, "10", "1000"));
    var duplicate = orders.create(117, "sell", sellInput);
    executions.accept(
        Long.toString(staff),
        "matched",
        new Request(
            "ORDER-PARTIAL",
            SECURITY,
            buy.orderId(),
            sell.orderId(),
            "3",
            "900",
            Instant.parse("2026-12-03T00:00:00Z")));
    var sellerOrder = orders.investorOrder(117, sell.orderId());
    var buyerOrder = orders.investorOrder(118, buy.orderId());

    // when
    var removed =
        orders.cancel(117, "cancel-sell", sell.orderId(), new Cancel(sellerOrder.version()));
    var repeated =
        orders.cancel(117, "cancel-sell", sell.orderId(), new Cancel(sellerOrder.version()));
    var canceledBuy =
        orders.cancel(118, "cancel-buy", buy.orderId(), new Cancel(buyerOrder.version()));
    var staffAuth = "Bearer " + tokens.issue(staff, "STAFF").value();

    // then
    assertThat(duplicate).isEqualTo(sell);
    assertThat(sell.reservedQuantity()).isEqualTo("10");
    assertThat(buy.reservedCash()).isEqualTo("10020");
    assertThat(buyerOrder.limitPrice()).isEqualTo("1000");
    assertThat(buyerOrder.estimatedFee()).isEqualTo("20");
    assertThat(sellerOrder.limitPrice()).isEqualTo("900");
    assertThat(sellerOrder.estimatedFee()).isEqualTo("18");
    assertThat(removed).isEqualTo(repeated);
    assertThat(removed.canceledQuantity()).isEqualTo("7");
    assertThat(removed.pendingSettlementQuantity()).isEqualTo("3");
    assertThat(canceledBuy.pendingSettlementQuantity()).isEqualTo("3");
    assertThat(orders.investorOrder(117, sell.orderId()).reservedQuantity()).isEqualTo("3");
    assertThat(orders.investorOrder(118, buy.orderId()).reservedCash()).isEqualTo("2705");
    assertThat(executions.requireReserved("ORDER-PARTIAL").quantity().toString()).isEqualTo("3");
    assertThat(
            jdbc.queryForObject(
                "SELECT reserved_quantity::text FROM broker.positions WHERE account_id=? AND security_id=?",
                String.class,
                SELLER,
                SECURITY))
        .isEqualTo("3");
    assertThat(
            jdbc.queryForObject(
                "SELECT reserved_amount::text FROM broker.cash_balances WHERE account_id=?",
                String.class,
                BUYER))
        .isEqualTo("2705");
    assertThat(orders.investorOrders(117, null, 0, 20).totalCount()).isEqualTo(1);
    mvc.perform(
            get("/api/v1/orders/{id}", sell.orderId()).header(HttpHeaders.AUTHORIZATION, staffAuth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("CANCELLED"));
    mvc.perform(
            get("/api/v1/orders")
                .param("status", "CANCELLED")
                .header(HttpHeaders.AUTHORIZATION, staffAuth))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalCount").value(2));
  }

  @Test
  void 잔고가_부족하거나_소유자가_다르거나_버전이_오래되면_주문을_변경하지_않는다() throws Exception {
    // given
    seed();
    var input = new Create(SELLER, SECURITY, Side.SELL, "10", "900");
    var order = orders.create(117, "sell", input);

    // when
    // then
    assertThatThrownBy(() -> orders.create(117, "second", input))
        .isInstanceOf(BusinessException.class)
        .hasMessage("TRADE-002");
    assertThatThrownBy(() -> orders.investorOrder(118, order.orderId()))
        .isInstanceOf(BusinessException.class)
        .hasMessage("COMMON-004");
    assertThatThrownBy(() -> orders.cancel(117, "stale", order.orderId(), new Cancel(1L)))
        .isInstanceOf(BusinessException.class)
        .hasMessage("COMMON-005");
    assertThat(orders.investorOrder(117, order.orderId()).status()).isEqualTo(OrderStatus.OPEN);
    mvc.perform(get("/api/v1/orders")).andExpect(status().isUnauthorized());
  }

  private long seed() throws Exception {
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    jdbc.update(
        "UPDATE broker.securities SET lifecycle_status='ISSUED',trading_status='OPEN' WHERE id=?",
        SECURITY);
    jdbc.update(
        """
        UPDATE broker.investors SET status='ACTIVE',mts_user_id=117
        WHERE id=(SELECT investor_id FROM broker.securities_accounts WHERE id=?)
        """,
        SELLER);
    jdbc.update(
        "UPDATE broker.securities_accounts SET status='ACTIVE',trading_enabled=true WHERE id=?",
        SELLER);
    UUID investor =
        jdbc.queryForObject(
            "INSERT INTO broker.investors(mts_user_id,status) VALUES (118,'ACTIVE') RETURNING id",
            UUID.class);
    jdbc.update(
        """
        INSERT INTO broker.securities_accounts(id,investor_id,institution_id,status,trading_enabled)
        SELECT ?,?,institution_id,'ACTIVE',true FROM broker.securities_accounts WHERE id=?
        """,
        BUYER,
        investor,
        SELLER);
    jdbc.update(
        "INSERT INTO broker.positions(account_id,security_id,confirmed_quantity) VALUES (?,?,10)",
        SELLER,
        SECURITY);
    jdbc.update(
        "INSERT INTO broker.cash_balances(account_id,confirmed_amount) VALUES (?,11000)", BUYER);
    return jdbc.queryForObject(
        "INSERT INTO broker.users(login_id,role,status) VALUES ('order-test','STAFF','ACTIVE') RETURNING id",
        Long.class);
  }
}
