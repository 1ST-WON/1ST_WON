package com.woncoin.broker.global.storage;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.util.StringUtils;
import org.springframework.validation.annotation.Validated;

// endpoint가 비면 AWS 기본 주소, 키가 둘 다 비면 AWS 기본 자격증명 체인(배포 환경의 IAM 역할)을 쓴다.
@Validated
@ConfigurationProperties("storage")
public record ObjectStorageProperties(
    String endpoint,
    @NotBlank String region,
    @NotBlank String bucket,
    String accessKey,
    String secretKey,
    boolean pathStyleAccess,
    @NotNull Duration connectTimeout,
    @NotNull Duration apiCallAttemptTimeout,
    @NotNull Duration apiCallTimeout) {

  public ObjectStorageProperties {
    if (StringUtils.hasText(accessKey) != StringUtils.hasText(secretKey)) {
      throw new IllegalArgumentException(
          "storage.access-key와 storage.secret-key는 함께 지정하거나 함께 비워야 합니다.");
    }
  }

  boolean hasEndpoint() {
    return StringUtils.hasText(endpoint);
  }

  boolean hasStaticCredentials() {
    return StringUtils.hasText(accessKey);
  }

  // 설정 바인딩 오류나 디버그 로그에 객체가 찍혀도 키가 남지 않게 한다.
  @Override
  public String toString() {
    return "ObjectStorageProperties[endpoint=%s, region=%s, bucket=%s, accessKey=%s, secretKey=%s, pathStyleAccess=%s, connectTimeout=%s, apiCallAttemptTimeout=%s, apiCallTimeout=%s]"
        .formatted(
            endpoint,
            region,
            bucket,
            masked(accessKey),
            masked(secretKey),
            pathStyleAccess,
            connectTimeout,
            apiCallAttemptTimeout,
            apiCallTimeout);
  }

  private static String masked(String value) {
    return StringUtils.hasText(value) ? "****" : "";
  }
}
