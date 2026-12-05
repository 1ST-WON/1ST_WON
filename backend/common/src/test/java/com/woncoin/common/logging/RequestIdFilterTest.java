package com.woncoin.common.logging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;

import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.slf4j.MDC;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class RequestIdFilterTest {

  private static final String UUID_PATTERN =
      "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

  private final RequestIdFilter filter = new RequestIdFilter();

  @Test
  void 헤더가_없으면_새_UUID를_만들어_응답_헤더로_돌려준다() throws Exception {
    // given
    var request = new MockHttpServletRequest("GET", "/api/v1/test");

    // when
    var response = filter(request, new AtomicReference<>());

    // then
    assertThat(response.getHeader(RequestIdFilter.HEADER)).matches(UUID_PATTERN);
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "abc-123",
        "Req_1.2-x",
        "0123456789012345678901234567890123456789012345678901234567890123"
      })
  void 형식에_맞는_요청_ID는_그대로_쓴다(String requestId) throws Exception {
    // given
    var request = new MockHttpServletRequest("GET", "/api/v1/test");
    request.addHeader(RequestIdFilter.HEADER, requestId);

    // when
    var response = filter(request, new AtomicReference<>());

    // then
    assertThat(response.getHeader(RequestIdFilter.HEADER)).isEqualTo(requestId);
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "abc\nfake=log",
        "abc def",
        "",
        "01234567890123456789012345678901234567890123456789012345678901234"
      })
  void 줄바꿈이_있거나_65자_이상이면_새_UUID로_바꾼다(String requestId) throws Exception {
    // given
    var request = new MockHttpServletRequest("GET", "/api/v1/test");
    request.addHeader(RequestIdFilter.HEADER, requestId);

    // when
    var response = filter(request, new AtomicReference<>());

    // then
    assertThat(response.getHeader(RequestIdFilter.HEADER)).matches(UUID_PATTERN);
  }

  @Test
  void 요청을_처리하는_동안만_MDC에_요청_ID가_있다() throws Exception {
    // given
    var request = new MockHttpServletRequest("GET", "/api/v1/test");
    request.addHeader(RequestIdFilter.HEADER, "req-1");
    var duringChain = new AtomicReference<String>();

    // when
    filter(request, duringChain);

    // then
    assertThat(duringChain.get()).isEqualTo("req-1");
    assertThat(MDC.get(LogFields.REQUEST_ID)).isNull();
  }

  @Test
  void 필터_체인이_예외를_던지면_예외를_받은_직후_MDC가_비어_있다() {
    // given
    var failing = new MockHttpServletRequest("GET", "/api/v1/test");
    failing.addHeader(RequestIdFilter.HEADER, "req-failed");
    var throwingChain =
        new MockFilterChain() {
          @Override
          public void doFilter(
              jakarta.servlet.ServletRequest req, jakarta.servlet.ServletResponse res)
              throws jakarta.servlet.ServletException {
            throw new jakarta.servlet.ServletException("boom");
          }
        };

    // when
    Throwable failed =
        catchThrowable(
            () -> filter.doFilter(failing, new MockHttpServletResponse(), throwingChain));
    var mdcRightAfter = MDC.getCopyOfContextMap();

    // then
    assertThat(failed).isInstanceOf(jakarta.servlet.ServletException.class);
    assertThat(mdcRightAfter).isNullOrEmpty();
  }

  @Test
  void 필터_체인이_예외를_던져도_같은_스레드의_다음_요청에_이전_요청_ID가_남지_않는다() throws Exception {
    // given
    var failing = new MockHttpServletRequest("GET", "/api/v1/test");
    failing.addHeader(RequestIdFilter.HEADER, "req-failed");
    var throwingChain =
        new MockFilterChain() {
          @Override
          public void doFilter(
              jakarta.servlet.ServletRequest req, jakarta.servlet.ServletResponse res)
              throws jakarta.servlet.ServletException {
            throw new jakarta.servlet.ServletException("boom");
          }
        };
    Throwable failed =
        catchThrowable(
            () -> filter.doFilter(failing, new MockHttpServletResponse(), throwingChain));
    var duringNext = new AtomicReference<String>();

    // when
    var response = filter(new MockHttpServletRequest("GET", "/api/v1/test"), duringNext);

    // then
    assertThat(failed).isInstanceOf(jakarta.servlet.ServletException.class);
    assertThat(MDC.get(LogFields.REQUEST_ID)).isNull();
    assertThat(duringNext.get())
        .isNotEqualTo("req-failed")
        .isEqualTo(response.getHeader(RequestIdFilter.HEADER));
  }

  private MockHttpServletResponse filter(
      MockHttpServletRequest request, AtomicReference<String> duringChain) throws Exception {
    var response = new MockHttpServletResponse();
    var chain =
        new MockFilterChain() {
          @Override
          public void doFilter(
              jakarta.servlet.ServletRequest req, jakarta.servlet.ServletResponse res) {
            duringChain.set(MDC.get(LogFields.REQUEST_ID));
          }
        };
    filter.doFilter(request, response, chain);
    return response;
  }
}
