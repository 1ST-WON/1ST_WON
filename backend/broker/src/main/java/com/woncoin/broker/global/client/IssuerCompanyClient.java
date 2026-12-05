package com.woncoin.broker.global.client;

import com.woncoin.broker.company.dto.CompanyReviews.CompanyState;
import com.woncoin.broker.company.dto.CompanyReviews.CompanyStates;
import com.woncoin.broker.company.dto.CompanyReviews.Status;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.integration.DeliveryResult;
import com.woncoin.common.integration.EventSender;
import com.woncoin.common.integration.IntegrationEvent;
import com.woncoin.common.logging.RequestIdPropagator;
import jakarta.validation.Validator;
import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriBuilder;
import tools.jackson.databind.ObjectMapper;

@Slf4j
@Component
public class IssuerCompanyClient implements EventSender {
  private static final String COMPANIES = "/api/v1/internal/broker/company-registrations";
  private static final String EVENTS = "/api/v1/internal/broker/events";
  private final RestClient client;
  private final String token;
  private final Validator validator;
  private final ObjectMapper mapper;

  public IssuerCompanyClient(
      @Value("${ISSUER_API_URL:http://localhost:8081}") String url,
      @Value("${BROKER_ISSUER_SERVICE_TOKEN:}") String token,
      @Value("${ISSUER_BROKER_SERVICE_TOKEN:}") String inboundToken,
      @Value("${BROKER_ISSUER_CONNECT_TIMEOUT_MS:3000}") long connectTimeoutMs,
      @Value("${BROKER_ISSUER_READ_TIMEOUT_MS:5000}") long readTimeoutMs,
      Validator validator,
      ObjectMapper mapper) {
    URI endpoint = URI.create(url);
    if (endpoint.getScheme() == null
        || !Set.of("http", "https").contains(endpoint.getScheme())
        || endpoint.getHost() == null
        || endpoint.getUserInfo() != null
        || endpoint.getQuery() != null
        || endpoint.getFragment() != null
        || !Set.of("", "/").contains(endpoint.getPath())) {
      throw new IllegalArgumentException("Invalid Issuer API URL");
    }
    var connectTimeout = Duration.ofMillis(connectTimeoutMs);
    var readTimeout = Duration.ofMillis(readTimeoutMs);
    if (!connectTimeout.isPositive()
        || !readTimeout.isPositive()
        || connectTimeout.plus(readTimeout).compareTo(Duration.ofSeconds(140)) >= 0) {
      throw new IllegalArgumentException("Issuer timeouts exceed relay lock budget");
    }
    var factory =
        new JdkClientHttpRequestFactory(
            HttpClient.newBuilder()
                .connectTimeout(connectTimeout)
                .followRedirects(HttpClient.Redirect.NEVER)
                .build());
    factory.setReadTimeout(readTimeout);
    this.client =
        RestClient.builder()
            .baseUrl(url)
            .requestFactory(factory)
            .requestInterceptor(RequestIdPropagator.INSTANCE)
            .build();
    this.token = token.equals(inboundToken) ? "" : token;
    this.validator = validator;
    this.mapper = mapper;
  }

  public CompanyStates list(Status status, int page, int size) {
    return query(
        uri -> {
          var builder = uri.path(COMPANIES).queryParam("page", page).queryParam("size", size);
          if (status != null) builder.queryParam("status", status.name());
          return builder.build();
        },
        CompanyStates.class);
  }

  public CompanyState get(UUID companyId) {
    return query(uri -> uri.path(COMPANIES + "/{id}").build(companyId), CompanyState.class);
  }

  private <T> T query(Function<UriBuilder, URI> uri, Class<T> type) {
    if (!ready()) throw queryFailure(CommonErrorCode.INTERNAL_ERROR, "unusable-service-token");
    try {
      return client
          .get()
          .uri(uri)
          .headers(h -> h.setBearerAuth(token))
          .exchange((request, response) -> {
            HttpStatusCode status = response.getStatusCode();
            if (status.value() == 404) throw new BusinessException(CommonErrorCode.NOT_FOUND);
            if (!status.is2xxSuccessful()) {
              throw queryFailure(
                  status.is5xxServerError() || status.value() == 429
                      ? CommonErrorCode.SERVICE_UNAVAILABLE
                      : CommonErrorCode.INTERNAL_ERROR,
                  "HTTP_" + status.value());
            }
            T body = mapper.readValue(response.getBody().readAllBytes(), type);
            if (body == null || !validator.validate(body).isEmpty()) {
              throw queryFailure(CommonErrorCode.INTERNAL_ERROR, "invalid-response");
            }
            return body;
          });
    } catch (ResourceAccessException e) {
      throw queryFailure(
          CommonErrorCode.SERVICE_UNAVAILABLE, e.getMostSpecificCause().getClass().getSimpleName());
    } catch (RestClientException | tools.jackson.core.JacksonException e) {
      throw queryFailure(CommonErrorCode.INTERNAL_ERROR, e.getClass().getSimpleName());
    }
  }

  private BusinessException queryFailure(CommonErrorCode code, String cause) {
    if (code == CommonErrorCode.SERVICE_UNAVAILABLE) {
      log.warn("Issuer company lookup unavailable: path={}, cause={}", COMPANIES, cause);
    } else {
      log.error("Issuer company lookup failed: path={}, cause={}", COMPANIES, cause);
    }
    return new BusinessException(code, new IllegalStateException(cause));
  }

  @Override
  public boolean ready() {
    return token.matches("[!-~]{32,}");
  }

  @Override
  public DeliveryResult send(IntegrationEvent event) {
    int status;
    try {
      status =
          client
              .post()
              .uri(EVENTS)
              .headers(h -> h.setBearerAuth(token))
              .contentType(MediaType.APPLICATION_JSON)
              .body(mapper.writeValueAsString(event))
              .exchange((request, response) -> response.getStatusCode().value());
    } catch (ResourceAccessException e) {
      return DeliveryResult.retry("IO_" + e.getMostSpecificCause().getClass().getSimpleName());
    } catch (RestClientException e) {
      return DeliveryResult.rejected("CLIENT_" + e.getClass().getSimpleName());
    }
    if (status >= 200 && status < 300) return DeliveryResult.delivered();
    if (status == 401 || status == 403) {
      log.error(
          "Issuer refused service authentication: status={}, eventId={}", status, event.eventId());
    }
    return status >= 500 || status == 429
        ? DeliveryResult.retry("HTTP_" + status)
        : DeliveryResult.rejected("HTTP_" + status);
  }
}
