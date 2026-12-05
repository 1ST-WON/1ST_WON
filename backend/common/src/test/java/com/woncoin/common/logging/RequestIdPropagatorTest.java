package com.woncoin.common.logging;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.client.MockClientHttpRequest;
import org.springframework.mock.http.client.MockClientHttpResponse;

class RequestIdPropagatorTest {

  @AfterEach
  void clearMdc() {
    MDC.clear();
  }

  @Test
  void 요청_ID가_있으면_다른_서비스_호출에_같은_헤더로_싣는다() throws Exception {
    // given
    MDC.put(LogFields.REQUEST_ID, "req-1");
    var request = new MockClientHttpRequest(HttpMethod.GET, URI.create("http://broker/api"));

    // when
    RequestIdPropagator.INSTANCE.intercept(
        request,
        new byte[0],
        (req, body) -> new MockClientHttpResponse(new byte[0], HttpStatus.OK));

    // then
    assertThat(request.getHeaders().getFirst(RequestIdFilter.HEADER)).isEqualTo("req-1");
  }

  @Test
  void 요청_밖이면_헤더를_싣지_않는다() throws Exception {
    // given
    var request = new MockClientHttpRequest(HttpMethod.GET, URI.create("http://broker/api"));

    // when
    RequestIdPropagator.INSTANCE.intercept(
        request,
        new byte[0],
        (req, body) -> new MockClientHttpResponse(new byte[0], HttpStatus.OK));

    // then
    assertThat(request.getHeaders().containsHeader(RequestIdFilter.HEADER)).isFalse();
  }
}
