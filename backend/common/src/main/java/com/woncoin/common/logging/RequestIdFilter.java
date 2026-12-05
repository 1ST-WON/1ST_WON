package com.woncoin.common.logging;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

// 보안 필터보다 앞에 두어 401·403 응답과 그 로그에도 같은 ID가 남게 한다.
// 받은 값은 로그에 그대로 들어가므로 줄바꿈 같은 문자로 로그 줄을 꾸며 넣지 못하게 형식이 맞을 때만 쓴다.
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RequestIdFilter extends OncePerRequestFilter {

  public static final String HEADER = "X-Request-Id";

  private static final Pattern ALLOWED = Pattern.compile("[A-Za-z0-9._-]{1,64}");

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    String requestId = resolve(request.getHeader(HEADER));
    response.setHeader(HEADER, requestId);
    try (var ignored = MDC.putCloseable(LogFields.REQUEST_ID, requestId)) {
      chain.doFilter(request, response);
    }
  }

  private static String resolve(String received) {
    if (received != null && ALLOWED.matcher(received).matches()) {
      return received;
    }
    return UUID.randomUUID().toString();
  }
}
