package com.woncoin.issuer.global.storage;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.mock;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import java.util.function.Consumer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import software.amazon.awssdk.awscore.exception.AwsErrorDetails;
import software.amazon.awssdk.core.exception.SdkClientException;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.S3Exception;

@ExtendWith(OutputCaptureExtension.class)
class S3ObjectStorageLogTest {

  private final S3Client client = mock(S3Client.class);
  private final S3ObjectStorage storage = new S3ObjectStorage(client, "issuer-documents");

  @Test
  @SuppressWarnings("unchecked")
  void 권한_오류는_500이고_로그에는_상태_코드와_예외_타입만_남는다(CapturedOutput output) {
    // given
    willThrow(
            S3Exception.builder()
                .message("RAW-SDK-MARKER")
                .statusCode(403)
                .awsErrorDetails(AwsErrorDetails.builder().errorCode("AccessDenied").build())
                .build())
        .given(client)
        .deleteObject(any(Consumer.class));

    // when
    Throwable thrown = catchThrowable(() -> storage.delete("company-documents/a.pdf"));

    // then
    assertThat(thrown)
        .isInstanceOfSatisfying(
            BusinessException.class,
            e -> assertThat(e.getErrorCode()).isEqualTo(CommonErrorCode.INTERNAL_ERROR));
    assertThat(output)
        .contains("status=403", "code=AccessDenied", "cause=" + S3Exception.class.getSimpleName())
        .doesNotContain("RAW-SDK-MARKER");
  }

  @Test
  @SuppressWarnings("unchecked")
  void 연결_실패는_503이고_로그에_원문_메시지가_남지_않는다(CapturedOutput output) {
    // given
    willThrow(SdkClientException.create("RAW-CLIENT-MARKER"))
        .given(client)
        .deleteObject(any(Consumer.class));

    // when
    Throwable thrown = catchThrowable(() -> storage.delete("company-documents/a.pdf"));

    // then
    assertThat(thrown)
        .isInstanceOfSatisfying(
            BusinessException.class,
            e -> assertThat(e.getErrorCode()).isEqualTo(CommonErrorCode.SERVICE_UNAVAILABLE));
    assertThat(output).contains("cause=SdkClientException").doesNotContain("RAW-CLIENT-MARKER");
  }
}
