package com.woncoin.issuer.global.client;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import jakarta.validation.Validator;
import jakarta.validation.constraints.NotNull;
import java.net.URI;
import java.net.http.HttpClient;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.InvalidMediaTypeException;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

// 다시 시도하면 될 수 있는 실패(5xx·429·연결·시간 초과, 본문 읽기 중 I/O 실패 포함)만 503이고, 토큰·요청·응답 계약이 어긋난 실패는
// 다시 시도해도 같아 500이다.
// BusinessException은 전역 처리기에서 로그 없이 응답만 되므로 원인은 여기서 남긴다. 로그와 예외 원인에는 경로·상태 코드·원인 예외의
// 클래스 이름만 남기고, 토큰과 Broker 응답 원문은 남기지 않는다.
@Slf4j
public class BrokerIssuerReportClient {

  private static final int MIN_TOKEN_LENGTH = 32;
  private static final String BASE_PATH = "/api/v1/internal/issuer";
  private static final String PROJECT_HEADER = "X-Issuer-Project-Id";

  private final RestClient broker;
  private final String token;
  private final Validator validator;
  private final ObjectMapper mapper =
      JsonMapper.builder().disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES).build();

  public BrokerIssuerReportClient(BrokerClientProperties properties, Validator validator) {
    URI endpoint = URI.create(properties.apiUrl());
    if (!Set.of("http", "https").contains(endpoint.getScheme())
        || endpoint.getHost() == null
        || endpoint.getUserInfo() != null
        || endpoint.getQuery() != null
        || endpoint.getFragment() != null
        || !Set.of("", "/").contains(endpoint.getPath())) {
      throw new IllegalArgumentException("Invalid Broker API URL");
    }
    this.token = properties.serviceToken();
    this.validator = validator;
    JdkClientHttpRequestFactory factory =
        new JdkClientHttpRequestFactory(
            HttpClient.newBuilder()
                .connectTimeout(properties.connectTimeout())
                .followRedirects(HttpClient.Redirect.NEVER)
                .build());
    factory.setReadTimeout(properties.readTimeout());
    this.broker = RestClient.builder().baseUrl(properties.apiUrl()).requestFactory(factory).build();
  }

  public UUID project(String resource, UUID id) {
    return get(path(resource, id, "project"), Map.of(), null, ProjectScope.class).projectId();
  }

  public <T> T report(
      String resource,
      UUID id,
      String report,
      UUID project,
      Map<String, Object> query,
      Class<T> type) {
    return get(path(resource, id, report), query, project, type);
  }

  // 상태 코드를 먼저 분류하고 2xx일 때만 본문을 읽는다. 오류 응답의 깨진 Content-Type이 분류를 가리지 않게 하려는 것이다.
  // 응답 DTO의 필수 값은 Bean Validation 제약으로 표시한다. 빠진 값을 그대로 넘기면 공개 API가 계약과 다른 본문을 돌려준다.
  public <T> T get(String path, Map<String, ?> query, UUID projectId, Class<T> type) {
    requireUsableToken(path);
    Received received;
    try {
      received =
          broker
              .get()
              .uri(builder -> {
                builder.path(path);
                query.forEach(builder::queryParam);
                return builder.build();
              })
              .headers(headers -> {
                headers.setBearerAuth(token);
                if (projectId != null) {
                  headers.set(PROJECT_HEADER, projectId.toString());
                }
              })
              .exchange((request, response) -> {
                HttpStatusCode status = response.getStatusCode();
                if (!status.is2xxSuccessful()) {
                  throw statusFailure(path, status);
                }
                return new Received(
                    response.getHeaders().getFirst(HttpHeaders.CONTENT_TYPE),
                    response.getBody().readAllBytes());
              });
    } catch (ResourceAccessException e) {
      log.warn("Broker 연결 실패 또는 시간 초과: path={}, cause={}", path, causeName(e));
      throw new BusinessException(
          CommonErrorCode.SERVICE_UNAVAILABLE,
          new BrokerCallFailure(path, "cause=" + causeName(e)));
    } catch (RestClientException e) {
      log.error("Broker 호출에 실패했다: path={}, cause={}", path, causeName(e));
      throw new BusinessException(
          CommonErrorCode.INTERNAL_ERROR, new BrokerCallFailure(path, "cause=" + causeName(e)));
    }
    return decode(path, received, type);
  }

  private <T> T decode(String path, Received received, Class<T> type) {
    if (!isJson(received.contentType()) || received.body().length == 0) {
      throw contractFailure(path, "body-missing-or-not-json");
    }
    T body;
    try {
      body = mapper.readValue(received.body(), type);
    } catch (JacksonException e) {
      throw contractFailure(path, "unreadable-json(" + e.getClass().getSimpleName() + ")");
    }
    if (body == null || !validator.validate(body).isEmpty()) {
      throw contractFailure(path, "required-field-missing");
    }
    return body;
  }

  // 길이만 보면 공백·제어 문자·비ASCII가 든 값이 헤더에 실리다 실패하고, 그 예외 메시지에 토큰이 그대로 들어간다.
  private void requireUsableToken(String path) {
    if (token == null
        || token.length() < MIN_TOKEN_LENGTH
        || !token.chars().allMatch(c -> c >= 0x21 && c <= 0x7E)) {
      log.error("Broker 서비스 토큰이 없거나 32자 미만이거나 헤더에 쓸 수 없는 문자가 있어 호출하지 않는다: path={}", path);
      throw new BusinessException(
          CommonErrorCode.INTERNAL_ERROR, new BrokerCallFailure(path, "reason=unusable-token"));
    }
  }

  private static boolean isJson(String contentType) {
    if (contentType == null) {
      return false;
    }
    try {
      MediaType mediaType = MediaType.parseMediaType(contentType);
      return MediaType.APPLICATION_JSON.isCompatibleWith(mediaType)
          || mediaType.getSubtype().endsWith("+json");
    } catch (InvalidMediaTypeException e) {
      return false;
    }
  }

  private static BusinessException contractFailure(String path, String reason) {
    log.error("Broker 응답이 계약과 다르다: path={}, reason={}", path, reason);
    return new BusinessException(
        CommonErrorCode.INTERNAL_ERROR, new BrokerCallFailure(path, "reason=" + reason));
  }

  private static BusinessException statusFailure(String path, HttpStatusCode status) {
    BrokerCallFailure cause = new BrokerCallFailure(path, "status=" + status.value());
    if (status.value() == 404) {
      return new BusinessException(CommonErrorCode.NOT_FOUND, cause);
    }
    if (status.is5xxServerError() || status.value() == 429) {
      log.warn("Broker 일시 장애: path={}, status={}", path, status.value());
      return new BusinessException(CommonErrorCode.SERVICE_UNAVAILABLE, cause);
    }
    log.error("Broker가 요청을 거절했다(토큰·요청 오류): path={}, status={}", path, status.value());
    return new BusinessException(CommonErrorCode.INTERNAL_ERROR, cause);
  }

  private static String path(String resource, UUID id, String report) {
    return BASE_PATH + "/" + resource + "/" + id + "/" + report;
  }

  private static String causeName(Exception e) {
    Throwable cause = e.getCause() == null ? e : e.getCause();
    return cause.getClass().getSimpleName();
  }

  private record Received(String contentType, byte[] body) {}

  private record ProjectScope(@NotNull UUID projectId) {}
}
