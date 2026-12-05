package com.woncoin.issuer.global.storage;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.then;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import java.io.InputStream;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Predicate;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.mock.web.MockMultipartFile;

@ExtendWith(OutputCaptureExtension.class)
class DocumentUploaderTest {

  private static final String KEY_PATTERN =
      "^company-documents/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.pdf$";
  private static final Predicate<String> NOT_REFERENCED = key -> false;
  private static final Predicate<String> REFERENCED = key -> true;

  private final ObjectStorage storage = mock(ObjectStorage.class);
  private final DocumentUploader uploader = new DocumentUploader(storage);
  private final DocumentFile file =
      DocumentFile.read(
          new MockMultipartFile("file", "원본.pdf", "text/plain", TestDocuments.pdf(32)));

  @Test
  void 저장하고_정상으로_끝나면_객체를_남기고_결과를_돌려준다() {
    // given
    AtomicReference<String> savedKey = new AtomicReference<>();
    AtomicBoolean checked = new AtomicBoolean();

    // when
    String result =
        uploader.upload(
            "company-documents",
            file,
            object -> {
              savedKey.set(object.key());
              object.markSaved();
              return "ok";
            },
            key -> {
              checked.set(true);
              return false;
            });

    // then
    assertThat(result).isEqualTo("ok");
    assertThat(savedKey.get()).matches(KEY_PATTERN);
    ArgumentCaptor<InputStream> content = ArgumentCaptor.forClass(InputStream.class);
    then(storage)
        .should()
        .put(eq(savedKey.get()), content.capture(), eq(32L), eq("application/pdf"));
    assertThat(content.getValue().markSupported()).isTrue();
    assertThat(checked.get()).isFalse();
    then(storage).should(never()).delete(anyString());
  }

  @Test
  void 저장_중_예외가_나고_가리키는_행이_없으면_객체를_지운다() {
    // given
    AtomicReference<String> savedKey = new AtomicReference<>();
    RuntimeException failure = new IllegalStateException("rolled back");

    // when
    Throwable thrown =
        catchThrowable(() ->
            uploader.upload(
                "company-documents",
                file,
                object -> {
                  savedKey.set(object.key());
                  object.markSaved();
                  throw failure;
                },
                NOT_REFERENCED));

    // then
    assertThat(thrown).isSameAs(failure);
    then(storage).should().delete(savedKey.get());
  }

  @Test
  void 커밋_단계에서_예외가_났어도_행이_객체를_가리키면_지우지_않는다(CapturedOutput output) {
    // given
    AtomicReference<String> savedKey = new AtomicReference<>();
    RuntimeException failure = new IllegalStateException("commit outcome unknown");

    // when
    Throwable thrown =
        catchThrowable(() ->
            uploader.upload(
                "company-documents",
                file,
                object -> {
                  savedKey.set(object.key());
                  object.markSaved();
                  throw failure;
                },
                REFERENCED));

    // then
    assertThat(thrown).isSameAs(failure);
    then(storage).should(never()).delete(anyString());
    assertThat(output).contains("WARN").contains(savedKey.get()).doesNotContain("원본.pdf");
  }

  @Test
  void 행_확인_조회가_실패하면_지우지_않고_키만_경고로_남긴다(CapturedOutput output) {
    // given
    AtomicReference<String> savedKey = new AtomicReference<>();
    RuntimeException failure = new IllegalStateException("rolled back");

    // when
    Throwable thrown =
        catchThrowable(() ->
            uploader.upload(
                "company-documents",
                file,
                object -> {
                  savedKey.set(object.key());
                  throw failure;
                },
                key -> {
                  throw new IllegalStateException("db down");
                }));

    // then
    assertThat(thrown).isSameAs(failure);
    then(storage).should(never()).delete(anyString());
    assertThat(output).contains("WARN").contains(savedKey.get()).doesNotContain("원본.pdf");
  }

  @Test
  void 멱등_재생으로_저장하지_않고_끝나면_확인_뒤_객체를_지우고_결과는_그대로_돌려준다() {
    // given
    AtomicReference<String> savedKey = new AtomicReference<>();

    // when
    String result =
        uploader.upload(
            "company-documents",
            file,
            object -> {
              savedKey.set(object.key());
              return "replayed";
            },
            NOT_REFERENCED);

    // then
    assertThat(result).isEqualTo("replayed");
    then(storage).should().delete(savedKey.get());
  }

  @Test
  void 삭제가_실패해도_원래_예외를_던지고_키만_경고로_남긴다(CapturedOutput output) {
    // given
    AtomicReference<String> savedKey = new AtomicReference<>();
    RuntimeException failure = new IllegalStateException("insert failed");
    willThrow(new BusinessException(CommonErrorCode.SERVICE_UNAVAILABLE))
        .given(storage)
        .delete(anyString());

    // when
    Throwable thrown =
        catchThrowable(() ->
            uploader.upload(
                "company-documents",
                file,
                object -> {
                  savedKey.set(object.key());
                  throw failure;
                },
                NOT_REFERENCED));

    // then
    assertThat(thrown).isSameAs(failure);
    assertThat(output).contains("WARN").contains(savedKey.get()).doesNotContain("원본.pdf");
  }

  @Test
  void 업로드가_예외로_끝나면_저장하지_않고_그_키_삭제를_한_번_시도한_뒤_원래_예외를_던진다() {
    // given
    BusinessException failure = new BusinessException(CommonErrorCode.SERVICE_UNAVAILABLE);
    willThrow(failure).given(storage).put(anyString(), any(), anyLong(), anyString());
    AtomicBoolean saveCalled = new AtomicBoolean();

    // when
    Throwable thrown =
        catchThrowable(() ->
            uploader.upload(
                "company-documents",
                file,
                object -> {
                  saveCalled.set(true);
                  return "never";
                },
                NOT_REFERENCED));

    // then
    assertThat(thrown).isSameAs(failure);
    assertThat(saveCalled.get()).isFalse();
    ArgumentCaptor<String> putKey = ArgumentCaptor.forClass(String.class);
    then(storage).should().put(putKey.capture(), any(), anyLong(), anyString());
    then(storage).should().delete(putKey.getValue());
  }

  @Test
  void 업로드_실패_뒤_삭제도_실패하면_원래_예외를_던진다() {
    // given
    BusinessException failure = new BusinessException(CommonErrorCode.SERVICE_UNAVAILABLE);
    willThrow(failure).given(storage).put(anyString(), any(), anyLong(), anyString());
    willThrow(new BusinessException(CommonErrorCode.INTERNAL_ERROR))
        .given(storage)
        .delete(anyString());

    // when
    Throwable thrown =
        catchThrowable(
            () -> uploader.upload("company-documents", file, object -> "never", NOT_REFERENCED));

    // then
    assertThat(thrown).isSameAs(failure);
  }

  @Test
  void 행_확인과_삭제가_실패해도_로그에는_예외_타입만_남고_원문_메시지는_남지_않는다(CapturedOutput output) {
    // given
    RuntimeException failure = new IllegalStateException("rolled back");
    willThrow(
            new BusinessException(
                CommonErrorCode.INTERNAL_ERROR, new IllegalStateException("RAW-SDK-MARKER")))
        .given(storage)
        .delete(anyString());

    // when
    catchThrowable(() ->
        uploader.upload(
            "company-documents",
            file,
            object -> {
              throw failure;
            },
            NOT_REFERENCED));
    catchThrowable(() ->
        uploader.upload(
            "company-documents",
            file,
            object -> {
              throw failure;
            },
            key -> {
              throw new IllegalStateException("RAW-SQL-MARKER");
            }));

    // then
    assertThat(output)
        .contains("cause=BusinessException(COMMON-999) <- IllegalStateException")
        .contains("cause=IllegalStateException")
        .doesNotContain("RAW-SDK-MARKER")
        .doesNotContain("RAW-SQL-MARKER");
  }
}
