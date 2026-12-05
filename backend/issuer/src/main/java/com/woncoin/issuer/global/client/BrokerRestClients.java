package com.woncoin.issuer.global.client;

import com.woncoin.common.logging.RequestIdPropagator;
import java.net.URI;
import java.net.http.HttpClient;
import java.util.Set;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

// 조회 클라이언트와 편지 전달 클라이언트가 같은 주소 검사·타임아웃·리다이렉트 금지를 쓴다.
final class BrokerRestClients {

  private BrokerRestClients() {}

  static RestClient create(BrokerClientProperties properties) {
    URI endpoint = URI.create(properties.apiUrl());
    if (!Set.of("http", "https").contains(endpoint.getScheme())
        || endpoint.getHost() == null
        || endpoint.getUserInfo() != null
        || endpoint.getQuery() != null
        || endpoint.getFragment() != null
        || !Set.of("", "/").contains(endpoint.getPath())) {
      throw new IllegalArgumentException("Invalid Broker API URL");
    }
    JdkClientHttpRequestFactory factory =
        new JdkClientHttpRequestFactory(
            HttpClient.newBuilder()
                .connectTimeout(properties.connectTimeout())
                .followRedirects(HttpClient.Redirect.NEVER)
                .build());
    factory.setReadTimeout(properties.readTimeout());
    return RestClient.builder()
        .baseUrl(properties.apiUrl())
        .requestFactory(factory)
        .requestInterceptor(RequestIdPropagator.INSTANCE)
        .build();
  }
}
