package com.woncoin.mts.global.exception;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.GlobalExceptionHandler;
import com.woncoin.common.security.AuthErrorCode;
import java.time.Duration;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class GlobalExceptionHandlerCauseCycleTest {

  private static final String URL = "/api/v1/mts/__test/errors/cycle";

  private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

  @ParameterizedTest
  @MethodSource("cyclicExceptions")
  void 원인_체인이_순환해도_제한_시간_안에_500_COMMON_999로_끝난다(Exception exception) {
    // given
    MockHttpServletRequest request = new MockHttpServletRequest("GET", URL);
    MockHttpServletResponse response = new MockHttpServletResponse();

    // when
    ResponseEntity<ProblemDetail> result =
        assertTimeoutPreemptively(
            Duration.ofSeconds(1), () -> handler.handleUnexpected(exception, request, response));

    // then
    assertThat(result.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
    assertThat(result.getBody()).isNotNull();
    assertThat(result.getBody().getProperties()).containsEntry("code", "COMMON-999");
    assertThat(result.getBody().getDetail()).isEqualTo("일시적인 오류가 발생했습니다. 잠시 후 다시 시도하세요.");
  }

  static Stream<Exception> cyclicExceptions() {
    return Stream.of(new SelfCausedException(), mutualCause(new RuntimeException("second")));
  }

  @Test
  void 순환하는_원인_체인_안의_BusinessException도_제한_시간_안에_그_에러_코드로_끝난다() {
    // given
    Exception exception = mutualCause(new BusinessException(AuthErrorCode.DUPLICATE_LOGIN_ID));
    MockHttpServletRequest request = new MockHttpServletRequest("GET", URL);
    MockHttpServletResponse response = new MockHttpServletResponse();

    // when
    ResponseEntity<ProblemDetail> result =
        assertTimeoutPreemptively(
            Duration.ofSeconds(1), () -> handler.handleUnexpected(exception, request, response));

    // then
    assertThat(result.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
    assertThat(result.getBody()).isNotNull();
    assertThat(result.getBody().getProperties()).containsEntry("code", "AUTH-006");
  }

  private static RuntimeException mutualCause(RuntimeException second) {
    RuntimeException first = new RuntimeException("first", second);
    second.initCause(first);
    return first;
  }

  static class SelfCausedException extends RuntimeException {

    @Override
    public synchronized Throwable getCause() {
      return this;
    }
  }
}
