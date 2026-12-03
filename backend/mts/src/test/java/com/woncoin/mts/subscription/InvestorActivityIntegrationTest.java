package com.woncoin.mts.subscription;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.sun.net.httpserver.HttpServer;
import com.woncoin.mts.global.support.IntegrationTestSupport;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

class InvestorActivityIntegrationTest extends IntegrationTestSupport {
  private static final String TOKEN = "mts-test-service-token-for-local-http-only";
  private static final AtomicReference<Seen> CAPTURED = new AtomicReference<>();
  private static final HttpServer BROKER = startBroker();
  @Autowired MockMvc mvc;

  @DynamicPropertySource
  static void brokerProperties(DynamicPropertyRegistry properties) {
    properties.add("BROKER_API_URL", () -> "http://127.0.0.1:" + BROKER.getAddress().getPort());
    properties.add("MTS_BROKER_SERVICE_TOKEN", () -> TOKEN);
  }

  @AfterAll
  static void stopBroker() {
    BROKER.stop(0);
  }

  @Test
  void 청약은_로그인_ID와_멱등키를_Broker에_전달한다() throws Exception {
    // given
    UUID offering = UUID.randomUUID();
    String body =
        "{\"accountId\":\""
            + UUID.randomUUID()
            + "\",\"quantity\":\"2\",\"acknowledgmentId\":\""
            + UUID.randomUUID()
            + "\"}";
    // when
    var result =
        mvc.perform(
            post("/api/v1/offerings/{id}/subscriptions", offering)
                .with(jwt().jwt(token -> token.subject("117")))
                .header("X-Mts-User-Id", "999")
                .header("Idempotency-Key", "order-1")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    // then
    result
        .andExpect(status().isCreated())
        .andExpect(header().exists("Location"))
        .andExpect(jsonPath("$.requiredMargin").value("20000"));
    var sent = CAPTURED.get();
    assertThat(sent)
        .isEqualTo(
            new Seen(
                "Bearer " + TOKEN,
                "117",
                "order-1",
                "/api/v1/internal/mts/offerings/" + offering + "/subscriptions"));
  }

  @Test
  void 투자자_인증과_멱등키가_필요하다() throws Exception {
    // given
    String body =
        "{\"accountId\":\""
            + UUID.randomUUID()
            + "\",\"quantity\":\"2\",\"acknowledgmentId\":\""
            + UUID.randomUUID()
            + "\"}";
    // when
    var unauthenticated = mvc.perform(get("/api/v1/rights-extinguishments"));
    var missingKey =
        mvc.perform(
            post("/api/v1/offerings/{id}/subscriptions", UUID.randomUUID())
                .with(jwt().jwt(token -> token.subject("117")))
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));
    // then
    unauthenticated.andExpect(status().isUnauthorized());
    missingKey.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("COMMON-001"));
  }

  private static HttpServer startBroker() {
    try {
      var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
      server.createContext(
          "/api/v1/internal/mts/executions",
          exchange -> {
            CAPTURED.set(
                new Seen(
                    exchange.getRequestHeaders().getFirst("Authorization"),
                    exchange.getRequestHeaders().getFirst("X-Mts-User-Id"),
                    null,
                    exchange.getRequestURI().getPath()));
            byte[] body =
                """
                {"tradeId":"T1","quantity":"3","price":"900","executedAt":"2026-12-03T00:00:00Z",
                 "cashStatus":"SETTLED","rightsTransferStatus":"FINALIZED","ledgerStatus":"APPLIED"}
                """
                    .getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length);
            try (var stream = exchange.getResponseBody()) {
              stream.write(body);
            }
          });
      server.createContext(
          "/api/v1/internal/mts",
          exchange -> {
            var headers = exchange.getRequestHeaders();
            CAPTURED.set(
                new Seen(
                    headers.getFirst("Authorization"),
                    headers.getFirst("X-Mts-User-Id"),
                    headers.getFirst("Idempotency-Key"),
                    exchange.getRequestURI().getPath()));
            var input =
                new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            boolean cash = exchange.getRequestURI().getPath().endsWith("/cash-balances");
            boolean order = exchange.getRequestURI().getPath().endsWith("/orders");
            boolean shortage = order && input.contains("\"quantity\":\"99\"");
            String response =
                cash
                    ? "{\"availableAmount\":\"7000\",\"withdrawableAmount\":\"7000\",\"reservedAmount\":\"3000\"}"
                    : shortage
                        ? "{\"code\":\"TRADE-003\"}"
                        : order
                            ? "{\"orderId\":\""
                                + UUID.randomUUID()
                                + "\",\"status\":\"OPEN\",\"filledQuantity\":\"0\",\"remainingQuantity\":\"1\",\"version\":0}"
                            : "{\"subscriptionId\":\""
                                + UUID.randomUUID()
                                + "\",\"status\":\"VALID\",\"quantity\":\"2\",\"requiredMargin\":\"20000\"}";
            byte[] body = response.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(
                cash ? 200 : shortage ? 422 : order ? 202 : 201, body.length);
            try (var stream = exchange.getResponseBody()) {
              stream.write(body);
            }
          });
      server.start();
      return server;
    } catch (IOException e) {
      throw new IllegalStateException("Test Broker failed to start", e);
    }
  }

  private record Seen(String authorization, String actor, String key, String path) {}

  @Test
  void 체결_조회는_로그인_주체와_브로커의_확정_상태를_전달한다() throws Exception {
    // given
    var request =
        get("/api/v1/executions/T1")
            .with(jwt().jwt(token -> token.subject("117")))
            .header("X-Mts-User-Id", "999");

    // when
    var response = mvc.perform(request);

    // then
    response
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.quantity").value("3"))
        .andExpect(jsonPath("$.cashStatus").value("SETTLED"))
        .andExpect(jsonPath("$.rightsTransferStatus").value("FINALIZED"))
        .andExpect(jsonPath("$.ledgerStatus").value("APPLIED"));
    assertThat(CAPTURED.get())
        .isEqualTo(new Seen("Bearer " + TOKEN, "117", null, "/api/v1/internal/mts/executions/T1"));
  }

  @Test
  void 주문은_멱등_키를_전달하고_브로커의_잔고_부족_오류를_유지한다() throws Exception {
    // given
    String body =
        """
        {"accountId":"%s","securityId":"%s","side":"BUY","quantity":"99","limitPrice":"900"}
        """
            .formatted(UUID.randomUUID(), UUID.randomUUID());

    // when
    var response =
        mvc.perform(
            post("/api/v1/orders")
                .with(jwt().jwt(token -> token.subject("117")))
                .header("Idempotency-Key", "order-1")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body));

    // then
    response
        .andExpect(status().isUnprocessableContent())
        .andExpect(jsonPath("$.code").value("TRADE-003"));
    assertThat(CAPTURED.get())
        .isEqualTo(new Seen("Bearer " + TOKEN, "117", "order-1", "/api/v1/internal/mts/orders"));
  }

  @Test
  void 원화_조회는_요청_헤더가_아닌_JWT의_투자자_ID를_전달한다() throws Exception {
    // given
    UUID account = UUID.randomUUID();

    // when
    var response =
        mvc.perform(
            get("/api/v1/accounts/{id}/cash-balances", account)
                .with(jwt().jwt(token -> token.subject("117")))
                .header("X-Mts-User-Id", "999"));

    // then
    response.andExpect(status().isOk()).andExpect(jsonPath("$.availableAmount").value("7000"));
    assertThat(CAPTURED.get())
        .isEqualTo(
            new Seen(
                "Bearer " + TOKEN,
                "117",
                null,
                "/api/v1/internal/mts/accounts/" + account + "/cash-balances"));
  }
}
