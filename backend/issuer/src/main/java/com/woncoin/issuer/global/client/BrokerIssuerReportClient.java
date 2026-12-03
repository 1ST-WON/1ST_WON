package com.woncoin.issuer.global.client;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.issuer.report.service.IssuerReportErrorCode;
import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

@Component
public class BrokerIssuerReportClient {
  private final RestClient broker;
  private final String token;

  public BrokerIssuerReportClient(
      @Value("${BROKER_API_URL:http://localhost:8082}") String url,
      @Value("${ISSUER_BROKER_SERVICE_TOKEN:}") String token) {
    URI endpoint = URI.create(url);
    if (!Set.of("http", "https").contains(endpoint.getScheme())
        || endpoint.getHost() == null
        || endpoint.getUserInfo() != null
        || endpoint.getQuery() != null
        || endpoint.getFragment() != null
        || !Set.of("", "/").contains(endpoint.getPath())) {
      throw new IllegalArgumentException("Invalid Broker API URL");
    }
    this.token = token;
    var factory =
        new JdkClientHttpRequestFactory(
            HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(3))
                .followRedirects(HttpClient.Redirect.NEVER)
                .build());
    factory.setReadTimeout(Duration.ofSeconds(5));
    broker =
        RestClient.builder()
            .baseUrl(url)
            .requestFactory(factory)
            .defaultStatusHandler(
                status -> !status.is2xxSuccessful(),
                (request, response) -> {
                  if (response.getStatusCode().value() == 404)
                    throw new BusinessException(CommonErrorCode.NOT_FOUND);
                  throw new BusinessException(IssuerReportErrorCode.BROKER_UNAVAILABLE);
                })
            .build();
  }

  public UUID project(String resource, UUID id) {
    return get(resource, id, "project", null, Map.of(), ProjectScope.class).projectId();
  }

  public <T> T report(
      String resource,
      UUID id,
      String report,
      UUID project,
      Map<String, Object> query,
      Class<T> type) {
    return get(resource, id, report, project, query, type);
  }

  private <T> T get(
      String resource,
      UUID id,
      String report,
      UUID project,
      Map<String, Object> query,
      Class<T> type) {
    if (token.length() < 32) throw new BusinessException(IssuerReportErrorCode.BROKER_UNAVAILABLE);
    try {
      var request =
          broker
              .get()
              .uri(builder -> {
                builder.pathSegment(
                    "api", "v1", "internal", "issuer", resource, id.toString(), report);
                query.forEach(builder::queryParam);
                return builder.build();
              })
              .headers(headers -> headers.setBearerAuth(token));
      if (project != null) request.header("X-Issuer-Project-Id", project.toString());
      T result = request.retrieve().body(type);
      if (result == null) throw new BusinessException(IssuerReportErrorCode.BROKER_UNAVAILABLE);
      return result;
    } catch (RestClientException e) {
      throw new BusinessException(IssuerReportErrorCode.BROKER_UNAVAILABLE);
    }
  }

  private record ProjectScope(UUID projectId) {}
}
