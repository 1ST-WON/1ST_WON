package com.woncoin.common.logging;

import static org.assertj.core.api.Assertions.assertThat;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import java.io.IOException;
import java.io.UncheckedIOException;
import org.junit.jupiter.api.Test;

class ExceptionTypesTest {

  @Test
  void 원인_사슬의_타입_이름만_남기고_메시지는_남기지_않는다() {
    // given
    var error =
        new BusinessException(
            CommonErrorCode.SERVICE_UNAVAILABLE,
            new UncheckedIOException(new IOException("RAW-MESSAGE-MARKER")));

    // when
    String chain = ExceptionTypes.chain(error);

    // then
    assertThat(chain)
        .isEqualTo("BusinessException(COMMON-009) <- UncheckedIOException <- IOException")
        .doesNotContain("RAW-MESSAGE-MARKER");
  }

  @Test
  void 원인_사슬은_다섯_단계까지만_남긴다() {
    // given
    Throwable error = new IllegalStateException("0");
    for (int i = 1; i < 8; i++) {
      error = new IllegalStateException(String.valueOf(i), error);
    }

    // when
    String chain = ExceptionTypes.chain(error);

    // then
    assertThat(chain.split(" <- ")).hasSize(5);
  }

  @Test
  void 위치_추적은_단계마다_타입과_위쪽_프레임만_남기고_메시지는_남기지_않는다() {
    // given
    var error =
        new IllegalStateException("RAW-OUTER-MARKER", new java.sql.SQLException("RAW-SQL-MARKER"));

    // when
    String trace = ExceptionTypes.trace(error);

    // then
    assertThat(trace)
        .startsWith("IllegalStateException\n  at " + ExceptionTypesTest.class.getName())
        .contains("caused by SQLException")
        .doesNotContain("RAW-OUTER-MARKER")
        .doesNotContain("RAW-SQL-MARKER");
    assertThat(trace.lines().filter(line -> line.startsWith("  at "))).hasSizeLessThanOrEqualTo(10);
  }

  @Test
  void 위치_추적은_서른_줄을_넘지_않는다() {
    // given
    Throwable error = new IllegalStateException("0");
    for (int i = 1; i < 8; i++) {
      error = new IllegalStateException(String.valueOf(i), error);
    }

    // when
    String trace = ExceptionTypes.trace(error);

    // then
    assertThat(trace.lines().count()).isLessThanOrEqualTo(31);
  }
}
