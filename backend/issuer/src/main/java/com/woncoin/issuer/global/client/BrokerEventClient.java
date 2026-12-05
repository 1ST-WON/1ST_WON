package com.woncoin.issuer.global.client;

import com.woncoin.common.integration.DeliveryResult;
import com.woncoin.common.integration.EventSender;
import com.woncoin.common.integration.IntegrationEvent;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

// 응답 분류는 조회 클라이언트와 같다. 5xx·429·연결·시간 초과는 다시 보내면 될 수 있어 재시도이고, 나머지는 다시 보내도 같아 바로 FAILED다.
// 로그와 실패 코드에는 상태 코드·원인 예외의 클래스 이름만 남기고, 토큰·편지 내용·Broker 응답 원문은 남기지 않는다.
@Slf4j
public class BrokerEventClient implements EventSender {

  static final String PATH = "/api/v1/internal/issuer/events";

  private final RestClient broker;
  private final String token;
  private final ObjectMapper mapper = JsonMapper.builder().build();

  public BrokerEventClient(BrokerClientProperties properties) {
    this.broker = BrokerRestClients.create(properties);
    this.token = properties.serviceToken();
  }

  @Override
  public boolean ready() {
    if (!ServiceToken.usable(token)) {
      log.error("Broker 서비스 토큰이 없거나 쓸 수 없어 편지를 보내지 않는다: path={}", PATH);
      return false;
    }
    return true;
  }

  @Override
  public DeliveryResult send(IntegrationEvent event) {
    int status;
    try {
      status =
          broker
              .post()
              .uri(PATH)
              .headers(headers -> headers.setBearerAuth(token))
              .contentType(MediaType.APPLICATION_JSON)
              .body(mapper.writeValueAsString(event))
              .exchange((request, response) -> response.getStatusCode().value());
    } catch (ResourceAccessException e) {
      return DeliveryResult.retry("IO_" + causeName(e));
    } catch (RestClientException e) {
      return DeliveryResult.rejected("CLIENT_" + causeName(e));
    }
    return classify(event, status);
  }

  private static DeliveryResult classify(IntegrationEvent event, int status) {
    if (status >= 200 && status < 300) {
      return DeliveryResult.delivered();
    }
    String code = "HTTP_" + status;
    if (status >= 500 || status == 429) {
      return DeliveryResult.retry(code);
    }
    if (status == 401 || status == 403) {
      log.error(
          "Broker가 서비스 토큰을 거절했다: path={}, status={}, eventId={}", PATH, status, event.eventId());
    }
    return DeliveryResult.rejected(code);
  }

  private static String causeName(Exception e) {
    Throwable cause = e.getCause() == null ? e : e.getCause();
    return cause.getClass().getSimpleName();
  }
}
