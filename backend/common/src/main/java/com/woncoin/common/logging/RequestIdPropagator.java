package com.woncoin.common.logging;

import java.io.IOException;
import org.slf4j.MDC;
import org.springframework.http.HttpRequest;
import org.springframework.http.client.ClientHttpRequestExecution;
import org.springframework.http.client.ClientHttpRequestInterceptor;
import org.springframework.http.client.ClientHttpResponse;

// 다른 서비스 호출에 지금 요청의 ID를 실어 두 서버 로그를 한 ID로 찾게 한다. 스케줄 작업처럼 요청 밖이면 싣지 않는다.
public final class RequestIdPropagator implements ClientHttpRequestInterceptor {

  public static final RequestIdPropagator INSTANCE = new RequestIdPropagator();

  private RequestIdPropagator() {}

  @Override
  public ClientHttpResponse intercept(
      HttpRequest request, byte[] body, ClientHttpRequestExecution execution) throws IOException {
    String requestId = MDC.get(LogFields.REQUEST_ID);
    if (requestId != null) {
      request.getHeaders().set(RequestIdFilter.HEADER, requestId);
    }
    return execution.execute(request, body);
  }
}
