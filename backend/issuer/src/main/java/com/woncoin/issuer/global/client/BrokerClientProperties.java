package com.woncoin.issuer.global.client;

import jakarta.validation.constraints.NotBlank;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.util.StringUtils;
import org.springframework.validation.annotation.Validated;

// 토큰이 비어 있어도 앱은 뜬다. 토큰이 필요한 조회만 호출 시점에 500으로 거절한다.
@Validated
@ConfigurationProperties("broker")
public record BrokerClientProperties(
    @NotBlank String apiUrl, String serviceToken, Duration connectTimeout, Duration readTimeout) {

  static final Duration DEFAULT_CONNECT_TIMEOUT = Duration.ofSeconds(3);
  static final Duration DEFAULT_READ_TIMEOUT = Duration.ofSeconds(5);

  // .env에 키만 있고 값이 비면 빈 환경 변수가 application.yml의 기본값을 덮어 null로 바인딩된다. 그때도 기본값을 쓴다.
  public BrokerClientProperties {
    connectTimeout = connectTimeout == null ? DEFAULT_CONNECT_TIMEOUT : connectTimeout;
    readTimeout = readTimeout == null ? DEFAULT_READ_TIMEOUT : readTimeout;
  }

  // 설정 바인딩 오류나 디버그 로그에 객체가 찍혀도 토큰이 남지 않게 한다.
  @Override
  public String toString() {
    return "BrokerClientProperties[apiUrl=%s, serviceToken=%s, connectTimeout=%s, readTimeout=%s]"
        .formatted(
            apiUrl, StringUtils.hasText(serviceToken) ? "****" : "", connectTimeout, readTimeout);
  }
}
