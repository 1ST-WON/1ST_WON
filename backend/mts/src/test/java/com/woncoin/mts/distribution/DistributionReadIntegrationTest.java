package com.woncoin.mts.distribution;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.sun.net.httpserver.HttpServer;
import com.woncoin.common.security.JwtTokenProvider;
import com.woncoin.mts.global.support.IntegrationTestSupport;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

class DistributionReadIntegrationTest extends IntegrationTestSupport {
  private static final String URL = "/api/v1/distributions";
  private static final String INTERNAL = "/api/v1/internal/mts/distributions";
  private static final String TOKEN = "mts-test-service-token-for-local-http-only";
  private static final UUID ROUND = UUID.fromString("92000000-0000-4000-8000-000000000076");
  private static final String DETAIL =
      """
      {"roundId":"%s","recordAt":"2026-12-01T00:00:00Z","eligibleQuantity":"2500",
       "payableAmount":"30000","paymentStatus":"PENDING"}
      """
          .formatted(ROUND);
  private static final AtomicReference<Reply> REPLY = new AtomicReference<>();
  private static final AtomicReference<Seen> SEEN = new AtomicReference<>();
  private static final HttpServer BROKER = startBroker();

  @Autowired private MockMvc mvc;
  @Autowired private JwtTokenProvider tokens;

  @DynamicPropertySource
  static void brokerProperties(DynamicPropertyRegistry registry) {
    registry.add("BROKER_API_URL", () -> "http://127.0.0.1:" + BROKER.getAddress().getPort());
    registry.add("MTS_BROKER_SERVICE_TOKEN", () -> TOKEN);
  }

  @BeforeEach
  void resetStub() {
    REPLY.set(new Reply(200, DETAIL));
    SEEN.set(null);
  }

  @AfterAll
  static void stopBroker() {
    BROKER.stop(0);
  }

  @Test
  void 목록과_상세에_JWT의_사용자_ID와_종목_필터를_전달한다() throws Exception {
    // given
    long actor = user("ACTIVE");
    String auth = authorization(actor);
    UUID security = UUID.randomUUID();
    REPLY.set(
        new Reply(
            200,
            """
            {"items":[%s],"page":1,"size":1,"totalCount":2}
            """
                .formatted(DETAIL)));

    // when
    var page =
        mvc.perform(
            get(URL)
                .header("Authorization", auth)
                .header("X-Mts-User-Id", "999")
                .param("securityId", security.toString())
                .param("page", "1")
                .param("size", "1"));

    // then
    page.andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].eligibleQuantity").value("2500"));
    assertThat(SEEN.get())
        .isEqualTo(
            new Seen(
                INTERNAL + "?securityId=" + security + "&page=1&size=1",
                Long.toString(actor),
                "Bearer " + TOKEN));
    REPLY.set(new Reply(200, DETAIL));
    mvc.perform(
            get(URL + "/{id}", ROUND)
                .header("Authorization", auth)
                .param("securityId", security.toString()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.payableAmount").value("30000"));
    assertThat(SEEN.get().uri()).isEqualTo(INTERNAL + "/" + ROUND + "?securityId=" + security);
  }

  @Test
  void 인증이나_페이지_검증이_실패하면_Broker를_호출하지_않는다() throws Exception {
    expectProblem(mvc.perform(get(URL)), 401, "AUTH-003");
    expectProblem(detail(authorization(user("SUSPENDED"))), 403, "AUTH-002");
    expectProblem(
        mvc.perform(
            get(URL).header("Authorization", authorization(user("ACTIVE"))).param("size", "101")),
        400,
        "COMMON-001");
    assertThat(SEEN.get()).isNull();
  }

  @Test
  void 내역_없음과_Broker_장애와_응답_계약_위반을_구분한다() throws Exception {
    String auth = authorization(user("ACTIVE"));
    REPLY.set(new Reply(404, "broken"));
    expectProblem(detail(auth), 404, "COMMON-004");
    REPLY.set(new Reply(503, "broken"));
    expectProblem(detail(auth), 503, "COMMON-009");
    REPLY.set(new Reply(401, "broken"));
    expectProblem(detail(auth), 500, "COMMON-999");
    REPLY.set(new Reply(200, "{}"));
    expectProblem(detail(auth), 500, "COMMON-999");
  }

  private ResultActions detail(String auth) throws Exception {
    return mvc.perform(get(URL + "/{id}", ROUND).header("Authorization", auth));
  }

  private String authorization(long userId) {
    return "Bearer " + tokens.issue(userId, "INVESTOR").value();
  }

  private long user(String status) {
    return ADMIN_JDBC.queryForObject(
        "INSERT INTO mts.users(login_id,role,status) VALUES (?,'INVESTOR',?) RETURNING id",
        Long.class,
        "test-" + status,
        status);
  }

  private static HttpServer startBroker() {
    try {
      var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
      server.createContext(
          INTERNAL,
          exchange -> {
            try (exchange) {
              var headers = exchange.getRequestHeaders();
              SEEN.set(
                  new Seen(
                      exchange.getRequestURI().toString(),
                      headers.getFirst("X-Mts-User-Id"),
                      headers.getFirst("Authorization")));
              var response = REPLY.get();
              byte[] body = response.body().getBytes(StandardCharsets.UTF_8);
              exchange.getResponseHeaders().set("Content-Type", "application/json");
              exchange.sendResponseHeaders(response.status(), body.length);
              exchange.getResponseBody().write(body);
            }
          });
      server.start();
      return server;
    } catch (IOException e) {
      throw new IllegalStateException(e);
    }
  }

  private record Reply(int status, String body) {}

  private record Seen(String uri, String actor, String authorization) {}
}
