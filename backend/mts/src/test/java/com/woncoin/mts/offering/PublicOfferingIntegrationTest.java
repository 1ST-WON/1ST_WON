package com.woncoin.mts.offering;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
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

class PublicOfferingIntegrationTest extends IntegrationTestSupport {

  private static final String URL = "/api/v1/offerings";
  private static final String INTERNAL = "/api/v1/internal/mts/offerings";
  private static final String TOKEN = "mts-test-service-token-for-local-http-only";
  private static final UUID OFFERING = UUID.fromString("92000000-0000-4000-8000-000000000009");
  private static final String DETAIL =
      """
      {"offeringId":"%s","title":"WattON Biz","unitPrice":"10000","targetQuantity":"10000",
       "riskSummary":null,"disclosureVersion":8,"opensAt":"2026-12-01T01:00:00Z",
       "closesAt":"2026-12-03T01:00:00Z"}
      """
          .formatted(OFFERING);
  private static final AtomicReference<Seen> SEEN = new AtomicReference<>();
  private static final AtomicReference<Reply> REPLY = new AtomicReference<>();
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
    SEEN.set(null);
    REPLY.set(new Reply(200, DETAIL));
  }

  @AfterAll
  static void stopBroker() {
    BROKER.stop(0);
  }

  @Test
  void 활성_투자자의_필터와_페이지를_전달하고_공개_목록을_반환한다() throws Exception {
    // given
    String auth = user("ACTIVE");
    REPLY.set(
        new Reply(
            200,
            """
            {"items":[%s],"page":1,"size":2,"totalCount":3}
            """
                .formatted(DETAIL)));

    // when
    var response =
        mvc.perform(
            get(URL)
                .header("Authorization", auth)
                .param("status", "CLOSED")
                .param("page", "1")
                .param("size", "2"));

    // then
    response
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalCount").value(3))
        .andExpect(jsonPath("$.items[0].offeringId").value(OFFERING.toString()));
    assertThat(SEEN.get())
        .isEqualTo(new Seen(INTERNAL, "status=CLOSED&page=1&size=2", "Bearer " + TOKEN));
  }

  @Test
  void 공개_상세는_투자설명서_버전과_문자열_금액을_반환한다() throws Exception {
    detail(user("ACTIVE"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.unitPrice").value("10000"))
        .andExpect(jsonPath("$.targetQuantity").value("10000"))
        .andExpect(jsonPath("$.disclosureVersion").value(8));
    assertThat(SEEN.get().path()).isEqualTo(INTERNAL + "/" + OFFERING);
  }

  @Test
  void 인증_또는_조회_입력_오류가_있으면_Broker를_호출하지_않는다() throws Exception {
    String active = user("ACTIVE");
    expectProblem(mvc.perform(get(URL)), 401, "AUTH-003");
    expectProblem(detail(user("SUSPENDED")), 403, "AUTH-002");
    expectProblem(detail("Bearer " + tokens.issue(100L, "INVESTOR").value()), 401, "AUTH-004");
    expectProblem(
        mvc.perform(get(URL).header("Authorization", active).param("status", "UNKNOWN")),
        400,
        "COMMON-001");
    expectProblem(
        mvc.perform(get(URL).header("Authorization", active).param("size", "101")),
        400,
        "COMMON-001");
    assertThat(SEEN.get()).isNull();
  }

  @Test
  void Broker_404와_일시_장애와_계약_오류를_구분한다() throws Exception {
    String active = user("ACTIVE");
    REPLY.set(new Reply(404, "not json"));
    expectProblem(detail(active), 404, "COMMON-004");
    REPLY.set(new Reply(503, "not json"));
    expectProblem(detail(active), 503, "COMMON-009");
    REPLY.set(new Reply(429, "not json"));
    expectProblem(detail(active), 503, "COMMON-009");
    REPLY.set(new Reply(401, "not json"));
    expectProblem(detail(active), 500, "COMMON-999");
    REPLY.set(new Reply(200, "{}"));
    expectProblem(detail(active), 500, "COMMON-999");
  }

  private ResultActions detail(String auth) throws Exception {
    return mvc.perform(get(URL + "/{id}", OFFERING).header("Authorization", auth));
  }

  @Test
  void 투자자는_공개된_투자설명서를_PDF로_받는다() throws Exception {
    // given
    String path = URL + "/" + OFFERING + "/disclosure";
    String auth = user("ACTIVE");
    REPLY.set(new Reply(200, "%PDF-1.7 demo", "application/pdf"));

    // when
    expectProblem(mvc.perform(get(path)), 401, "AUTH-003");
    assertThat(SEEN.get()).isNull();
    var response = mvc.perform(get(path).header("Authorization", auth));

    // then
    response
        .andExpect(status().isOk())
        .andExpect(content().contentType("application/pdf"))
        .andExpect(content().string("%PDF-1.7 demo"));
    assertThat(SEEN.get())
        .isEqualTo(new Seen(INTERNAL + "/" + OFFERING + "/disclosure", null, "Bearer " + TOKEN));
    REPLY.set(new Reply(404, "missing"));
    expectProblem(mvc.perform(get(path).header("Authorization", auth)), 404, "COMMON-004");
  }

  private String user(String status) {
    Long id =
        ADMIN_JDBC.queryForObject(
            "INSERT INTO mts.users(login_id, role, status) VALUES (?, 'INVESTOR', ?) RETURNING id",
            Long.class,
            "test-" + status,
            status);
    return "Bearer " + tokens.issue(id, "INVESTOR").value();
  }

  private static HttpServer startBroker() {
    try {
      var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
      server.createContext(
          INTERNAL,
          exchange -> {
            try (exchange) {
              var uri = exchange.getRequestURI();
              SEEN.set(
                  new Seen(
                      uri.getPath(),
                      uri.getQuery(),
                      exchange.getRequestHeaders().getFirst("Authorization")));
              var reply = REPLY.get();
              byte[] body = reply.body().getBytes(StandardCharsets.UTF_8);
              exchange.getResponseHeaders().set("Content-Type", reply.contentType());
              exchange.sendResponseHeaders(reply.status(), body.length);
              exchange.getResponseBody().write(body);
            }
          });
      server.start();
      return server;
    } catch (IOException e) {
      throw new IllegalStateException(e);
    }
  }

  private record Seen(String path, String query, String authorization) {}

  private record Reply(int status, String body, String contentType) {
    private Reply(int status, String body) {
      this(status, body, "application/json");
    }
  }
}
