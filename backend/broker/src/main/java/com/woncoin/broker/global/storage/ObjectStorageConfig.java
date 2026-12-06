package com.woncoin.broker.global.storage;

import java.net.URI;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.checksums.RequestChecksumCalculation;
import software.amazon.awssdk.core.checksums.ResponseChecksumValidation;
import software.amazon.awssdk.http.urlconnection.UrlConnectionHttpClient;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3ClientBuilder;

@Configuration
@EnableConfigurationProperties(ObjectStorageProperties.class)
public class ObjectStorageConfig {

  // SDK 기본값은 요청마다 무결성 체크섬을 붙이는데 S3 호환 저장소가 모두 지원하지는 않는다. 필수인 요청에만 붙여 MinIO와 S3에서 같게 동작시킨다.
  @Bean(destroyMethod = "close")
  public S3Client objectStorageS3Client(ObjectStorageProperties properties) {
    S3ClientBuilder builder =
        S3Client.builder()
            .region(Region.of(properties.region()))
            .httpClientBuilder(
                UrlConnectionHttpClient.builder().connectionTimeout(properties.connectTimeout()))
            .overrideConfiguration(override ->
                override
                    .apiCallAttemptTimeout(properties.apiCallAttemptTimeout())
                    .apiCallTimeout(properties.apiCallTimeout()))
            .forcePathStyle(properties.pathStyleAccess())
            .requestChecksumCalculation(RequestChecksumCalculation.WHEN_REQUIRED)
            .responseChecksumValidation(ResponseChecksumValidation.WHEN_REQUIRED);
    if (properties.hasEndpoint()) {
      builder.endpointOverride(URI.create(properties.endpoint()));
    }
    if (properties.hasStaticCredentials()) {
      builder.credentialsProvider(
          StaticCredentialsProvider.create(
              AwsBasicCredentials.create(properties.accessKey(), properties.secretKey())));
    } else {
      builder.credentialsProvider(DefaultCredentialsProvider.builder().build());
    }
    return builder.build();
  }

  @Bean
  public ObjectStorage objectStorage(
      S3Client objectStorageS3Client, ObjectStorageProperties properties) {
    return new S3ObjectStorage(objectStorageS3Client, properties.bucket());
  }
}
