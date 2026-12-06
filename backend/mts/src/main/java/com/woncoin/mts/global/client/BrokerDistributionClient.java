package com.woncoin.mts.global.client;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.logging.RequestIdPropagator;
import com.woncoin.common.mts.InvestorDistributions.Detail;
import com.woncoin.common.mts.InvestorDistributions.Page;
import com.woncoin.common.mts.InvestorDistributions.PageRequest;
import jakarta.validation.Validator;
import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.InvalidMediaTypeException;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

@Component
@Slf4j
public class BrokerDistributionClient {
  private static final String PATH = "/api/v1/internal/mts/distributions";

  private final RestClient broker;
  private final String token;
  private final ObjectMapper mapper;
  private final Validator validator;

  public BrokerDistributionClient(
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
        || !Set.of("", "/").contains(endpoint.getPath())) {
      throw new IllegalArgumentException("Invalid Broker API URL");
    }
    var factory =
        new JdkClientHttpRequestFactory(
            HttpClient.newBuilder()
                .connectTimeout(connectTimeout)
                .followRedirects(HttpClient.Redirect.NEVER)
                .build());
    factory.setReadTimeout(readTimeout);
    this.broker =
        RestClient.builder()
            .baseUrl(url)
            .requestFactory(factory)
            .requestInterceptor(RequestIdPropagator.INSTANCE)
            .build();
    this.token = token;
    this.mapper = mapper;
    this.validator = validator;
  }

  public Page list(long actor, UUID security, PageRequest page) {
    return read(
        PATH,
        actor,
        broker
            .get()
            .uri(builder ->
                builder
                    .path(PATH)
                    .queryParamIfPresent("securityId", Optional.ofNullable(security))
                    .queryParam("page", page.page())
                    .queryParam("size", page.size())
                    .build()),
        Page.class);
  }

  public Detail detail(long actor, UUID round, UUID security) {
    String path = PATH + "/{id}";
    return read(
        path,
        actor,
        broker
            .get()
            .uri(builder ->
                builder
                    .path(path)
                    .queryParamIfPresent("securityId", Optional.ofNullable(security))
                    .build(round)),
        Detail.class);
  }

  private <T> T read(
      String path, long actor, RestClient.RequestHeadersSpec<?> request, Class<T> type) {
    if (token.length() < 32 || !token.chars().allMatch(c -> c >= 0x21 && c <= 0x7E)) {
      throw failure(path, "unusable-token", CommonErrorCode.INTERNAL_ERROR);
    }
    Reply reply;
    try {
      reply =
          request
              .headers(headers -> {
                headers.setBearerAuth(token);
                headers.set("X-Mts-User-Id", Long.toString(actor));
              })
              .exchange((sent, received) -> {
                var status = received.getStatusCode();
                if (status.value() == 404) {
                  throw new BusinessException(
                      CommonErrorCode.NOT_FOUND, new BrokerCallFailure(path, "404"));
                }
                if (!status.is2xxSuccessful()) {
                  var code =
                      status.is5xxServerError() || status.value() == 429
                          ? CommonErrorCode.SERVICE_UNAVAILABLE
                          : CommonErrorCode.INTERNAL_ERROR;
                  throw failure(path, Integer.toString(status.value()), code);
                }
                return new Reply(
                    received.getHeaders().getFirst(HttpHeaders.CONTENT_TYPE),
                    received.getBody().readAllBytes());
              });
    } catch (ResourceAccessException e) {
      throw failure(path, e.getClass().getSimpleName(), CommonErrorCode.SERVICE_UNAVAILABLE);
    } catch (RestClientException e) {
      throw failure(path, e.getClass().getSimpleName(), CommonErrorCode.INTERNAL_ERROR);
    }
    return decode(path, reply, type);
  }

  private <T> T decode(String path, Reply reply, Class<T> type) {
    T result;
    try {
      if (reply == null
          || reply.contentType() == null
          || reply.body().length == 0
          || !MediaType.APPLICATION_JSON.isCompatibleWith(
              MediaType.parseMediaType(reply.contentType()))) {
        throw failure(path, "missing-json-response", CommonErrorCode.INTERNAL_ERROR);
      }
      result = mapper.readValue(reply.body(), type);
    } catch (InvalidMediaTypeException | JacksonException e) {
      throw failure(path, e.getClass().getSimpleName(), CommonErrorCode.INTERNAL_ERROR);
    }
    if (result == null || !validator.validate(result).isEmpty()) {
      throw failure(path, "invalid-response-fields", CommonErrorCode.INTERNAL_ERROR);
    }
    return result;
  }

  private static BusinessException failure(String path, String reason, CommonErrorCode code) {
    if (code == CommonErrorCode.SERVICE_UNAVAILABLE) {
      log.warn("Broker 분배 조회 일시 장애: path={}, reason={}", path, reason);
    } else {
      log.error("Broker 분배 조회 실패: path={}, reason={}", path, reason);
    }
    return new BusinessException(code, new BrokerCallFailure(path, reason));
  }

  private record Reply(String contentType, byte[] body) {}

  private static final class BrokerCallFailure extends RuntimeException {
    private BrokerCallFailure(String path, String reason) {
      super("path=" + path + ", reason=" + reason, null, false, true);
    }
  }
}
