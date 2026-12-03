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
  private static final UUID ACCOUNT = UUID.fromString("92000000-0000-4000-8000-000000000006");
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

  @Test
  void 계좌_개설과_조회는_로그인한_투자자_ID로_Broker에_위임한다() throws Exception {
    // given
    var investor = jwt().jwt(token -> token.subject("117"));
    // when
    var opened =
        mvc.perform(
            post("/api/v1/accounts")
                .with(investor)
                .header("X-Mts-User-Id", "999")
                .header("Idempotency-Key", "open-1"));
    var openRequest = CAPTURED.get();
    var retrieved = mvc.perform(get("/api/v1/accounts").with(investor));
    // then
    opened
        .andExpect(status().isAccepted())
        .andExpect(header().string("Location", "/api/v1/accounts"));
    retrieved
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.accountId").value(ACCOUNT.toString()));
    assertThat(openRequest)
        .isEqualTo(new Seen("Bearer " + TOKEN, "117", "open-1", "/api/v1/internal/mts/accounts"));
  }

  @Test
  void 설명서_확인과_주문_검증을_위임하고_원화와_좌수를_문자열로_요청한다() throws Exception {
    // given
    var investor = jwt().jwt(token -> token.subject("117"));
    UUID offering = UUID.randomUUID();
    String disclosure =
        """
        {"accountId":"%s","disclosureVersion":1}
        """
            .formatted(ACCOUNT);
    String order =
        """
        {"accountId":"%s","securityId":"%s","side":"BUY","quantity":"3","limitPrice":"1200"}
        """
            .formatted(ACCOUNT, UUID.randomUUID());
    // when
    var acknowledged =
        mvc.perform(
            post("/api/v1/offerings/{id}/disclosure-acknowledgments", offering)
                .with(investor)
                .header("Idempotency-Key", "ack-1")
                .contentType(MediaType.APPLICATION_JSON)
                .content(disclosure));
    var validated =
        mvc.perform(
            post("/api/v1/order-validations")
                .with(investor)
                .contentType(MediaType.APPLICATION_JSON)
                .content(order));
    var invalid =
        mvc.perform(
            post("/api/v1/order-validations")
                .with(investor)
                .contentType(MediaType.APPLICATION_JSON)
                .content(order.replace("\"3\"", "3")));
    // then
    acknowledged.andExpect(status().isCreated()).andExpect(jsonPath("$.eligible").value(true));
    validated.andExpect(status().isOk()).andExpect(jsonPath("$.requiredCash").value("3607"));
    invalid.andExpect(status().isBadRequest());
    assertThat(CAPTURED.get())
        .isEqualTo(
            new Seen("Bearer " + TOKEN, "117", null, "/api/v1/internal/mts/order-validations"));
  }

  private static HttpServer startBroker() {
    try {
      var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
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
            exchange.getRequestBody().readAllBytes();
            String path = exchange.getRequestURI().getPath();
            String method = exchange.getRequestMethod();
            int statusCode = 201;
            String response;
            if (path.endsWith("/accounts")) {
              statusCode = "POST".equals(method) ? 202 : 200;
              response =
                  """
                  {"accountId":"%s","status":"PENDING","subscriptionEnabled":false,"tradingEnabled":false}
                  """
                      .formatted(ACCOUNT);
            } else if (path.endsWith("/disclosure-acknowledgments")) {
              response =
                  """
                  {"acknowledgmentId":"%s","eligible":true,"reasonCodes":[],"checkedAt":"2026-12-01T00:00:00Z"}
                  """
                      .formatted(UUID.randomUUID());
            } else if (path.endsWith("/order-validations")) {
              statusCode = 200;
              response =
                  """
                  {"eligible":true,"estimatedFee":"7","requiredCash":"3607","reasonCodes":[]}
                  """;
            } else {
              response =
                  """
                  {"subscriptionId":"%s","status":"VALID","quantity":"2","requiredMargin":"20000"}
                  """
                      .formatted(UUID.randomUUID());
            }
            byte[] body = response.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(statusCode, body.length);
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
}
