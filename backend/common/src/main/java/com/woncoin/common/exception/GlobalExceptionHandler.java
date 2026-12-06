package com.woncoin.common.exception;

import com.woncoin.common.logging.ExceptionTypes;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.net.URI;
import java.util.ArrayList;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Set;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.TypeMismatchException;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.async.AsyncRequestNotUsableException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.server.ResponseStatusException;

@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

  private static final URI ABOUT_BLANK = URI.create("about:blank");

  @ExceptionHandler(BusinessException.class)
  public ResponseEntity<ProblemDetail> handleBusiness(
      BusinessException e, HttpServletRequest request) {
    return problem(e.getErrorCode(), request);
  }

  // multipart 파서 메시지에는 요청 원문 일부가 들어갈 수 있어 응답·로그에 옮기지 않는다. 크기 초과도 MultipartException이다.
  @ExceptionHandler({
    MethodArgumentNotValidException.class,
    HttpMessageNotReadableException.class,
    MethodArgumentTypeMismatchException.class,
    MultipartException.class,
    MissingServletRequestPartException.class
  })
  public ResponseEntity<ProblemDetail> handleInvalidInput(Exception e, HttpServletRequest request) {
    return problem(CommonErrorCode.INVALID_INPUT, request);
  }

  @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
  public ResponseEntity<ProblemDetail> handleUnsupportedMediaType(
      HttpMediaTypeNotSupportedException e, HttpServletRequest request) {
    return problem(CommonErrorCode.UNSUPPORTED_MEDIA_TYPE, request);
  }

  @ExceptionHandler(Exception.class)
  public ResponseEntity<ProblemDetail> handleUnexpected(
      Exception e, HttpServletRequest request, HttpServletResponse response) throws Exception {
    // 이미 커밋된 응답에는 상태와 본문을 다시 쓸 수 없다. 처리기가 없을 때처럼 원래 예외를 그대로 올려 보낸다.
    if (response.isCommitted()) {
      throw e;
    }
    // Spring은 최상위 예외에 맞는 처리기가 없으면 원인 예외로 처리기를 찾는다. 이 처리기가 최상위에서 먼저 잡히므로 원인 쪽 처리기를 직접 이어 준다.
    List<Throwable> chain = causeChain(e);
    for (Throwable cause : chain.subList(1, chain.size())) {
      if (cause instanceof BusinessException business) {
        return handleBusiness(business, request);
      }
      if (cause instanceof MethodArgumentNotValidException
          || cause instanceof HttpMessageNotReadableException) {
        return handleInvalidInput((Exception) cause, request);
      }
      if (cause instanceof HttpMediaTypeNotSupportedException unsupported) {
        return handleUnsupportedMediaType(unsupported, request);
      }
    }
    // 같은 예외를 다시 던지면 이 처리기는 빠지고, 다음 순서인 Spring 기본 처리(상태 코드 예외, 404·405 등)나 보안 필터가 원래대로 응답한다.
    if (handledElsewhere(e, chain)) {
      throw e;
    }
    // 예외 메시지에는 SQL 값·요청 원문이 섞일 수 있어 타입과 위치만 남긴다.
    log.error(
        "처리하지 못한 예외: {} {}\n{}",
        request.getMethod(),
        request.getRequestURI(),
        ExceptionTypes.trace(e));
    return problem(CommonErrorCode.INTERNAL_ERROR, request);
  }

  // 검사 범위는 각 처리기가 실제로 보는 범위와 맞춘다. 기본 처리는 최상위만, 상태 코드 처리는 Exception인 원인까지, 보안 필터는 원인 전체를 본다.
  private static boolean handledElsewhere(Exception e, List<Throwable> chain) {
    if (e instanceof ErrorResponse
        || e instanceof TypeMismatchException
        || e instanceof AsyncRequestNotUsableException) {
      return true;
    }
    for (Throwable cause : chain) {
      if (!(cause instanceof Exception)) {
        break;
      }
      if (cause instanceof ResponseStatusException
          || AnnotatedElementUtils.hasAnnotation(cause.getClass(), ResponseStatus.class)) {
        return true;
      }
    }
    return chain.stream()
        .anyMatch(cause ->
            cause instanceof AccessDeniedException || cause instanceof AuthenticationException);
  }

  // 원인이 자기 자신이거나 서로를 가리키는 예외도 끝나도록, 이미 본 객체를 만나면 멈춘다. 원인 순회는 모두 이 메서드를 쓴다.
  private static List<Throwable> causeChain(Throwable e) {
    Set<Throwable> visited = Collections.newSetFromMap(new IdentityHashMap<>());
    List<Throwable> chain = new ArrayList<>();
    for (Throwable cause = e; cause != null && visited.add(cause); cause = cause.getCause()) {
      chain.add(cause);
    }
    return chain;
  }

  private ResponseEntity<ProblemDetail> problem(ErrorCode errorCode, HttpServletRequest request) {
    ProblemDetail body =
        ProblemDetail.forStatusAndDetail(errorCode.getStatus(), errorCode.getDetail());
    body.setType(ABOUT_BLANK);
    body.setInstance(URI.create(request.getRequestURI()));
    body.setProperty("code", errorCode.getCode());

    ResponseEntity.BodyBuilder response = ResponseEntity.status(errorCode.getStatus());
    if (errorCode.getStatus() == HttpStatus.UNAUTHORIZED) {
      response.header(HttpHeaders.WWW_AUTHENTICATE, "Bearer");
    }
    return response.body(body);
  }
}
