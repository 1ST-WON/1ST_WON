package com.woncoin.broker.projectreview.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.sun.net.httpserver.HttpServer;
import com.woncoin.broker.projectreview.dto.ProjectReviews.DocumentType;
import com.woncoin.broker.projectreview.service.ProjectRiskModel.Material;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.ai.openai.OpenAiChatOptions;
import tools.jackson.databind.json.JsonMapper;

class OpenAiProjectRiskModelTest {
  @Test
  void 구조화된_응답을_요청하고_호출_오류를_자동_재시도하지_않는다() throws Exception {
    // given
    var mapper = JsonMapper.builder().build();
    var calls = new AtomicInteger();
    var requestBody = new AtomicReference<String>();
    var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    String assessment =
        """
        {"sufficient":true,"businessPlanRisk":20,"fundingPlanRisk":40,"evidenceRisk":60,
        "reasons":["증빙 검토 필요"],"followUps":["견적 확인"]}
        """;
    String completion =
        """
        {"id":"test","object":"chat.completion","created":1,"model":"test-model",
        "choices":[{"index":0,"message":{"role":"assistant","content":%s},"finish_reason":"stop"}]}
        """
            .formatted(mapper.writeValueAsString(assessment));
    server.createContext(
        "/v1/chat/completions",
        exchange -> {
          try (exchange) {
            boolean first = calls.incrementAndGet() == 1;
            if (first) {
              requestBody.set(
                  new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            }
            byte[] body =
                (first ? completion : "{\"error\":{\"message\":\"제한\"}}")
                    .getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(first ? 200 : 429, body.length);
            exchange.getResponseBody().write(body);
          }
        });
    server.start();
    try {
      var options =
          OpenAiChatOptions.builder()
              .baseUrl("http://127.0.0.1:" + server.getAddress().getPort() + "/v1")
              .apiKey("test-risk-model")
              .model("test-model")
              .timeout(Duration.ofSeconds(2))
              .maxRetries(0)
              .store(false)
              .build();
      var model = new OpenAiProjectRiskModel(options, mapper);
      var material = new Material("신제품 출시", "생산", "400000000", List.of(DocumentType.BUSINESS_PLAN));

      // when
      var result = model.assess(material);

      // then
      assertThat(result.evidenceRisk()).isEqualTo(60);
      var request = mapper.readTree(requestBody.get());
      assertThat(request.at("/response_format/type").asText()).isEqualTo("json_schema");
      assertThat(request.at("/messages/1/content").asText())
          .contains("\"businessCost\":\"400000000\"");
      assertThatThrownBy(() -> model.assess(material))
          .isInstanceOfSatisfying(
              BusinessException.class,
              exception ->
                  assertThat(exception.getErrorCode())
                      .isEqualTo(CommonErrorCode.SERVICE_UNAVAILABLE));
      assertThat(calls.get()).isEqualTo(2);
    } finally {
      server.stop(0);
    }
  }
}
