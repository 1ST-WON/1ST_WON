package com.woncoin.issuer.global.storage;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.logging.ExceptionTypes;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import software.amazon.awssdk.awscore.exception.AwsServiceException;
import software.amazon.awssdk.core.exception.SdkClientException;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.core.sync.ResponseTransformer;
import software.amazon.awssdk.services.s3.S3Client;

// BusinessException은 전역 처리기에서 로그 없이 응답만 되므로 원인은 여기서 남긴다. 키에는 개인정보·비밀값이 없다.
// SDK 예외 메시지에는 요청 정보가 섞일 수 있어 로그에는 예외 타입과 상태 코드만 남긴다.
@Slf4j
@RequiredArgsConstructor
public class S3ObjectStorage implements ObjectStorage {

  private final S3Client client;
  private final String bucket;

  @Override
  public void put(String key, InputStream content, long size, String contentType) {
    if (!content.markSupported()) {
      throw new IllegalArgumentException("재시도할 수 있도록 mark/reset을 지원하는 스트림이어야 합니다.");
    }
    // SDK 기본 RequestBody.fromInputStream은 128KiB까지만 되돌릴 수 있어, 파일 전체를 되돌리도록 직접 mark한다.
    content.mark(Math.toIntExact(size));
    InputStream notClosing =
        new FilterInputStream(content) {
          @Override
          public void close() {}
        };
    try {
      client.putObject(
          request -> request.bucket(bucket).key(key).contentType(contentType).contentLength(size),
          RequestBody.fromContentProvider(
              () -> {
                reset(content);
                return notClosing;
              },
              size,
              contentType));
    } catch (SdkException e) {
      throw failure("put", key, e);
    }
  }

  @Override
  public byte[] get(String key) {
    try {
      return client.getObjectAsBytes(request -> request.bucket(bucket).key(key)).asByteArray();
    } catch (SdkException e) {
      throw failure("get", key, e);
    }
  }

  @Override
  public byte[] get(String key, long maxSize) {
    try (InputStream in =
        client.getObject(
            request -> request.bucket(bucket).key(key), ResponseTransformer.toInputStream())) {
      byte[] content = in.readNBytes(Math.toIntExact(maxSize) + 1);
      if (content.length > maxSize) {
        log.error("객체가 허용 크기를 넘는다: key={}, maxSize={}", key, maxSize);
        throw new BusinessException(CommonErrorCode.INTERNAL_ERROR);
      }
      return content;
    } catch (SdkException e) {
      throw failure("get", key, e);
    } catch (IOException e) {
      log.warn("객체 읽기 일시 장애: key={}, cause={}", key, ExceptionTypes.chain(e));
      throw new BusinessException(CommonErrorCode.SERVICE_UNAVAILABLE, e);
    }
  }

  @Override
  public void delete(String key) {
    try {
      client.deleteObject(request -> request.bucket(bucket).key(key));
    } catch (SdkException e) {
      throw failure("delete", key, e);
    }
  }

  private static void reset(InputStream content) {
    try {
      content.reset();
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  // 연결 실패·제한 시간 초과·5xx·요청 제한은 다시 시도하면 될 수 있어 503이다. 나머지 4xx(권한, 잘못된 키, 없는 버킷·객체)는 설정이나 데이터 문제라
  // 500이다.
  private static BusinessException failure(String operation, String key, SdkException e) {
    Integer status = e instanceof AwsServiceException service ? service.statusCode() : null;
    if (isTransient(e)) {
      log.warn(
          "객체 저장소 {} 일시 장애: key={}, status={}, cause={}",
          operation,
          key,
          status,
          ExceptionTypes.chain(e));
      return new BusinessException(CommonErrorCode.SERVICE_UNAVAILABLE, e);
    }
    log.error(
        "객체 저장소 {} 실패: key={}, status={}, code={}, cause={}",
        operation,
        key,
        status,
        e instanceof AwsServiceException service && service.awsErrorDetails() != null
            ? service.awsErrorDetails().errorCode()
            : null,
        ExceptionTypes.chain(e));
    return new BusinessException(CommonErrorCode.INTERNAL_ERROR, e);
  }

  private static boolean isTransient(SdkException e) {
    if (e instanceof SdkClientException) {
      return true;
    }
    return e instanceof AwsServiceException service
        && (service.statusCode() >= 500 || service.isThrottlingException());
  }
}
