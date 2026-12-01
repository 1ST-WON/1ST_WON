package com.woncoin.broker.global.security;

import com.woncoin.broker.auth.exception.AuthErrorCode;
import com.woncoin.broker.global.exception.BusinessException;
import com.woncoin.broker.global.exception.CommonErrorCode;
import com.woncoin.broker.global.exception.ErrorCode;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.jwt.JwtValidationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerExceptionResolver;

// 필터에서 난 인증·인가 실패도 @RestControllerAdvice 한 곳에서 같은 ProblemDetail 형식으로 응답하게 넘긴다.
@Component
public class SecurityErrorHandler implements AuthenticationEntryPoint, AccessDeniedHandler {

  private final HandlerExceptionResolver handlerExceptionResolver;

  public SecurityErrorHandler(
      @Qualifier("handlerExceptionResolver") HandlerExceptionResolver handlerExceptionResolver) {
    this.handlerExceptionResolver = handlerExceptionResolver;
  }

  @Override
  public void commence(
      HttpServletRequest request,
      HttpServletResponse response,
      AuthenticationException authException) {
    resolve(request, response, toErrorCode(authException));
  }

  @Override
  public void handle(
      HttpServletRequest request,
      HttpServletResponse response,
      AccessDeniedException accessDeniedException) {
    resolve(request, response, CommonErrorCode.ACCESS_DENIED);
  }

  private void resolve(
      HttpServletRequest request, HttpServletResponse response, ErrorCode errorCode) {
    handlerExceptionResolver.resolveException(
        request, response, null, new BusinessException(errorCode));
  }

  private static AuthErrorCode toErrorCode(AuthenticationException exception) {
    if (!(exception instanceof OAuth2AuthenticationException)) {
      return AuthErrorCode.AUTHENTICATION_REQUIRED;
    }
    return isExpired(exception) ? AuthErrorCode.EXPIRED_TOKEN : AuthErrorCode.INVALID_TOKEN;
  }

  private static boolean isExpired(Throwable exception) {
    for (Throwable cause = exception; cause != null; cause = cause.getCause()) {
      if (cause instanceof JwtValidationException validation) {
        return validation.getErrors().stream()
            .anyMatch(error -> JwtExpiryValidator.EXPIRED_ERROR_CODE.equals(error.getErrorCode()));
      }
    }
    return false;
  }
}
