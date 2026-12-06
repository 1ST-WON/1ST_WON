package com.woncoin.mts.global.client;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.exception.ErrorCode;
import com.woncoin.common.logging.RequestIdPropagator;
import com.woncoin.common.mts.AccountPin;
import com.woncoin.common.mts.InvestorReadiness.*;
import com.woncoin.common.mts.PublicOfferings;
import com.woncoin.common.mts.PublicOfferings.Filter;
import com.woncoin.common.mts.PublicOfferings.Offering;
import com.woncoin.mts.subscription.dto.InvestorActivity.*;
import com.woncoin.mts.trading.dto.Executions;
import com.woncoin.mts.trading.dto.Orders;
import com.woncoin.mts.trading.dto.TradingRead;
import jakarta.validation.Validator;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Optional;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.InvalidMediaTypeException;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.ObjectMapper;

@Component
@Slf4j
public class BrokerInvestorClient {
  private static final String PREFIX = "/api/v1/internal/mts";
  private final RestClient broker;
  private final String token;
  private final ObjectMapper mapper;
  private final Validator validator;

  public BrokerInvestorClient(
      @Value("${BROKER_API_URL:http://localhost:8082}") String url,
      @Value("${MTS_BROKER_SERVICE_TOKEN:}") String token,
      @Value("${MTS_BROKER_CONNECT_TIMEOUT:PT3S}") Duration connectTimeout,
      @Value("${MTS_BROKER_READ_TIMEOUT:PT5S}") Duration readTimeout,
      ObjectMapper mapper,
      Validator validator) {
    URI endpoint = URI.create(url);
    if (!("http".equals(endpoint.getScheme()) || "https".equals(endpoint.getScheme()))
        || endpoint.getHost() == null
        || endpoint.getUserInfo() != null
        || endpoint.getQuery() != null
        || endpoint.getFragment() != null
        || !java.util.Set.of("", "/").contains(endpoint.getPath())) {
      throw new IllegalArgumentException("Invalid Broker API URL");
    }
    this.token = token;
    this.mapper = mapper;
    this.validator = validator;
    var factory =
        new JdkClientHttpRequestFactory(
            HttpClient.newBuilder()
                .connectTimeout(connectTimeout)
                .followRedirects(HttpClient.Redirect.NEVER)
                .build());
    factory.setReadTimeout(readTimeout);
    broker =
        RestClient.builder()
            .baseUrl(url)
            .requestFactory(factory)
            .requestInterceptor(RequestIdPropagator.INSTANCE)
            .defaultStatusHandler(
                status -> !status.is2xxSuccessful(),
                (request, response) -> {
                  HttpStatus status = HttpStatus.resolve(response.getStatusCode().value());
                  if (status == null
                      || !status.is4xxClientError()
                      || status == HttpStatus.UNAUTHORIZED) throw unavailable();
                  String code;
                  try {
                    code = mapper.readTree(response.getBody()).path("code").stringValue("");
                  } catch (IOException | tools.jackson.core.JacksonException e) {
                    throw unavailable();
                  }
                  String pinDetail =
                      switch (code) {
                        case "PIN-001" -> "계좌 비밀번호를 먼저 등록해 주세요.";
                        case "PIN-002" -> "계좌 비밀번호가 이미 등록되어 있습니다.";
                        case "PIN-003" -> "계좌 비밀번호가 올바르지 않습니다.";
                        case "PIN-004" -> "실패 횟수를 초과했습니다. 잠시 후 다시 시도해 주세요.";
                        default -> null;
                      };
                  if (pinDetail != null) {
                    throw new BusinessException(new RemoteError(status, code, pinDetail));
                  }
                  if (!code.matches("(COMMON|OFFER|TRADE)-[0-9]{3}")) throw unavailable();
                  throw new BusinessException(
                      new RemoteError(status, code, "Broker가 요청을 처리할 수 없습니다."));
                })
            .build();
  }

  public PublicOfferings.Page publicOfferings(Filter filter) {
    String path = PREFIX + "/offerings";
    return readOffering(
        path,
        broker
            .get()
            .uri(builder ->
                builder
                    .path(path)
                    .queryParamIfPresent("status", Optional.ofNullable(filter.status()))
                    .queryParam("page", filter.page())
                    .queryParam("size", filter.size())
                    .build()),
        PublicOfferings.Page.class);
  }

  public Offering publicOffering(UUID id) {
    String path = PREFIX + "/offerings/{id}";
    return readOffering(path, broker.get().uri(path, id), Offering.class);
  }

  private <T> T readOffering(String path, RestClient.RequestHeadersSpec<?> request, Class<T> type) {
    return decodeOffering(path, readOfferingResponse(path, request), type);
  }

  public byte[] offeringDisclosure(UUID id) {
    String path = PREFIX + "/offerings/{id}/disclosure";
    var response = readOfferingResponse(path, broker.get().uri(path, id));
    if (response == null
        || response.contentType() == null
        || response.body().length == 0
        || !MediaType.APPLICATION_PDF_VALUE.equalsIgnoreCase(response.contentType())) {
      throw offeringFailure(path, "missing-pdf-response", CommonErrorCode.INTERNAL_ERROR);
    }
    return response.body();
  }

  private OfferingResponse readOfferingResponse(
      String path, RestClient.RequestHeadersSpec<?> request) {
    if (token.length() < 32 || !token.chars().allMatch(c -> c >= 0x21 && c <= 0x7E)) {
      throw offeringFailure(path, "unusable-token", CommonErrorCode.INTERNAL_ERROR);
    }

    try {
      return request
          .headers(headers -> headers.setBearerAuth(token))
          .exchange((outbound, response) -> {
            int status = response.getStatusCode().value();
            if (!response.getStatusCode().is2xxSuccessful()) {
              if (status == 404) {
                throw new BusinessException(
                    CommonErrorCode.NOT_FOUND, new BrokerOfferingFailure(path, "status=404"));
              }
              var code =
                  status >= 500 && status <= 599 || status == 429
                      ? CommonErrorCode.SERVICE_UNAVAILABLE
                      : CommonErrorCode.INTERNAL_ERROR;
              throw offeringFailure(path, "status=" + status, code);
            }
            return new OfferingResponse(
                response.getHeaders().getFirst(HttpHeaders.CONTENT_TYPE),
                response.getBody().readAllBytes());
          });
    } catch (ResourceAccessException e) {
      throw offeringFailure(
          path, e.getClass().getSimpleName(), CommonErrorCode.SERVICE_UNAVAILABLE);
    } catch (RestClientException e) {
      throw offeringFailure(path, e.getClass().getSimpleName(), CommonErrorCode.INTERNAL_ERROR);
    }
  }

  private <T> T decodeOffering(String path, OfferingResponse received, Class<T> type) {
    T result;
    try {
      if (received == null
          || received.contentType() == null
          || !MediaType.APPLICATION_JSON.isCompatibleWith(
              MediaType.parseMediaType(received.contentType()))
          || received.body().length == 0) {
        throw offeringFailure(path, "missing-json-response", CommonErrorCode.INTERNAL_ERROR);
      }
      result = mapper.readValue(received.body(), type);
    } catch (InvalidMediaTypeException | tools.jackson.core.JacksonException e) {
      throw offeringFailure(path, e.getClass().getSimpleName(), CommonErrorCode.INTERNAL_ERROR);
    }
    if (result == null || !validator.validate(result).isEmpty()) {
      throw offeringFailure(path, "invalid-response-fields", CommonErrorCode.INTERNAL_ERROR);
    }
    return result;
  }

  private static BusinessException offeringFailure(
      String path, String reason, CommonErrorCode code) {
    if (code == CommonErrorCode.SERVICE_UNAVAILABLE) {
      log.warn("Broker 공모 조회 일시 장애: path={}, reason={}", path, reason);
    } else {
      log.error("Broker 공모 조회 실패: path={}, reason={}", path, reason);
    }
    return new BusinessException(code, new BrokerOfferingFailure(path, reason));
  }

  private record OfferingResponse(String contentType, byte[] body) {}

  private static final class BrokerOfferingFailure extends RuntimeException {
    private BrokerOfferingFailure(String path, String reason) {
      super("path=" + path + ", reason=" + reason, null, false, true);
    }
  }

  public Applied apply(String actor, String key, UUID offering, Apply data) {
    return read(() ->
        authorize(broker.post().uri(PREFIX + "/offerings/{id}/subscriptions", offering), actor)
            .header("Idempotency-Key", key)
            .body(data)
            .retrieve()
            .body(Applied.class));
  }

  public Account account(String actor) {
    return read(() ->
        authorize(broker.get().uri(PREFIX + "/accounts"), actor).retrieve().body(Account.class));
  }

  public Account open(String actor, String key, AccountPin request) {
    return read(() ->
        authorize(broker.post().uri(PREFIX + "/accounts"), actor)
            .header("Idempotency-Key", key)
            .body(request)
            .retrieve()
            .body(Account.class));
  }

  public void registerPin(String actor, UUID id, String key, AccountPin request) {
    read(() ->
        authorize(broker.post().uri(PREFIX + "/accounts/{id}/pin-registrations", id), actor)
            .header("Idempotency-Key", key)
            .body(request)
            .retrieve()
            .toBodilessEntity());
  }

  public void verifyPin(String actor, UUID id, AccountPin request) {
    read(() ->
        authorize(broker.post().uri(PREFIX + "/accounts/{id}/pin-verifications", id), actor)
            .body(request)
            .retrieve()
            .toBodilessEntity());
  }

  public DisclosureAcknowledged acknowledge(
      String actor, String key, UUID offering, DisclosureRequest data) {
    return read(() ->
        authorize(
                broker.post().uri(PREFIX + "/offerings/{id}/disclosure-acknowledgments", offering),
                actor)
            .header("Idempotency-Key", key)
            .body(data)
            .retrieve()
            .body(DisclosureAcknowledged.class));
  }

  public OrderValidation validateOrder(String actor, OrderValidationRequest data) {
    return read(() ->
        authorize(broker.post().uri(PREFIX + "/order-validations"), actor)
            .body(data)
            .retrieve()
            .body(OrderValidation.class));
  }

  public Subscription find(String actor, UUID id) {
    return read(() ->
        authorize(broker.get().uri(PREFIX + "/subscriptions/{id}", id), actor)
            .retrieve()
            .body(Subscription.class));
  }

  public Page<Subscription> list(String actor, UUID offering, Status status, int page, int size) {
    return read(() ->
        authorize(
                broker
                    .get()
                    .uri(builder ->
                        builder
                            .path(PREFIX + "/subscriptions")
                            .queryParamIfPresent("offeringId", Optional.ofNullable(offering))
                            .queryParamIfPresent("status", Optional.ofNullable(status))
                            .queryParam("page", page)
                            .queryParam("size", size)
                            .build()),
                actor)
            .retrieve()
            .body(new ParameterizedTypeReference<Page<Subscription>>() {}));
  }

  public Page<Extinguishment> extinguishments(String actor, UUID security, int page, int size) {
    return read(() ->
        authorize(
                broker
                    .get()
                    .uri(builder ->
                        builder
                            .path(PREFIX + "/rights-extinguishments")
                            .queryParamIfPresent("securityId", Optional.ofNullable(security))
                            .queryParam("page", page)
                            .queryParam("size", size)
                            .build()),
                actor)
            .retrieve()
            .body(new ParameterizedTypeReference<Page<Extinguishment>>() {}));
  }

  public TradingRead.Cash cash(String actor, UUID id) {
    return read(() ->
        authorize(broker.get().uri(PREFIX + "/accounts/{id}/cash-balances", id), actor)
            .retrieve()
            .body(TradingRead.Cash.class));
  }

  public TradingRead.Page<TradingRead.Position> positions(
      String actor, UUID account, int page, int size) {
    return read(() ->
        authorize(
                broker
                    .get()
                    .uri(builder ->
                        builder
                            .path(PREFIX + "/positions")
                            .queryParamIfPresent("accountId", Optional.ofNullable(account))
                            .queryParam("page", page)
                            .queryParam("size", size)
                            .build()),
                actor)
            .retrieve()
            .body(new ParameterizedTypeReference<TradingRead.Page<TradingRead.Position>>() {}));
  }

  public TradingRead.Position position(String actor, UUID account, UUID security) {
    return read(() ->
        authorize(
                broker
                    .get()
                    .uri(builder ->
                        builder
                            .path(PREFIX + "/positions/{securityId}")
                            .queryParamIfPresent("accountId", Optional.ofNullable(account))
                            .build(security)),
                actor)
            .retrieve()
            .body(TradingRead.Position.class));
  }

  public TradingRead.Page<TradingRead.Security> tradableSecurities(
      String actor, TradingRead.TradingStatus status, int page, int size) {
    return read(() ->
        authorize(
                broker
                    .get()
                    .uri(builder ->
                        builder
                            .path(PREFIX + "/tradable-securities")
                            .queryParam("status", status.name())
                            .queryParam("page", page)
                            .queryParam("size", size)
                            .build()),
                actor)
            .retrieve()
            .body(new ParameterizedTypeReference<TradingRead.Page<TradingRead.Security>>() {}));
  }

  public TradingRead.Security tradableSecurity(String actor, UUID security) {
    return read(() ->
        authorize(broker.get().uri(PREFIX + "/tradable-securities/{id}", security), actor)
            .retrieve()
            .body(TradingRead.Security.class));
  }

  public Orders.Order createOrder(String actor, String key, Orders.Create request) {
    return read(() ->
        authorize(broker.post().uri(PREFIX + "/orders"), actor)
            .header("Idempotency-Key", key)
            .body(request)
            .retrieve()
            .body(Orders.Order.class));
  }

  public TradingRead.Page<Orders.Order> orders(
      String actor, Orders.Status status, int page, int size) {
    return read(() ->
        authorize(
                broker
                    .get()
                    .uri(builder ->
                        builder
                            .path(PREFIX + "/orders")
                            .queryParamIfPresent("status", Optional.ofNullable(status))
                            .queryParam("page", page)
                            .queryParam("size", size)
                            .build()),
                actor)
            .retrieve()
            .body(new ParameterizedTypeReference<TradingRead.Page<Orders.Order>>() {}));
  }

  public Orders.Order order(String actor, UUID id) {
    return read(() ->
        authorize(broker.get().uri(PREFIX + "/orders/{id}", id), actor)
            .retrieve()
            .body(Orders.Order.class));
  }

  public Orders.Cancellation cancelOrder(String actor, String key, UUID id, Orders.Cancel request) {
    return read(() ->
        authorize(broker.post().uri(PREFIX + "/orders/{id}/cancellations", id), actor)
            .header("Idempotency-Key", key)
            .body(request)
            .retrieve()
            .body(Orders.Cancellation.class));
  }

  public TradingRead.Page<Executions.Detail> executions(
      String actor, UUID order, UUID security, Executions.Status status, int page, int size) {
    return read(() ->
        authorize(
                broker
                    .get()
                    .uri(builder ->
                        builder
                            .path(PREFIX + "/executions")
                            .queryParamIfPresent("orderId", Optional.ofNullable(order))
                            .queryParamIfPresent("securityId", Optional.ofNullable(security))
                            .queryParamIfPresent("status", Optional.ofNullable(status))
                            .queryParam("page", page)
                            .queryParam("size", size)
                            .build()),
                actor)
            .retrieve()
            .body(new ParameterizedTypeReference<TradingRead.Page<Executions.Detail>>() {}));
  }

  public Executions.Detail execution(String actor, String tradeId) {
    return read(() ->
        authorize(broker.get().uri(PREFIX + "/executions/{tradeId}", tradeId), actor)
            .retrieve()
            .body(Executions.Detail.class));
  }

  private <T extends RestClient.RequestHeadersSpec<?>> T authorize(T request, String actor) {
    request.headers(headers -> headers.setBearerAuth(token)).header("X-Mts-User-Id", actor);
    return request;
  }

  private <T> T read(java.util.function.Supplier<T> operation) {
    if (token.length() < 32) throw unavailable();
    try {
      T result = operation.get();
      if (result == null) throw unavailable();
      return result;
    } catch (RestClientException e) {
      throw unavailable();
    }
  }

  private static BusinessException unavailable() {
    return new BusinessException(
        new RemoteError(
            HttpStatus.SERVICE_UNAVAILABLE, "COMMON-009", "Broker 연동 서비스에 연결할 수 없습니다."));
  }

  private record RemoteError(HttpStatus getStatus, String getCode, String getDetail)
      implements ErrorCode {}
}
