package com.woncoin.broker.global.exception;

import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class GlobalExceptionHandler {

  private static final URI ABOUT_BLANK = URI.create("about:blank");

  @ExceptionHandler(BusinessException.class)
  public ResponseEntity<ProblemDetail> handleBusiness(
      BusinessException e, HttpServletRequest request) {
    return problem(e.getErrorCode(), request);
  }

  @ExceptionHandler({MethodArgumentNotValidException.class, HttpMessageNotReadableException.class})
  public ResponseEntity<ProblemDetail> handleInvalidInput(Exception e, HttpServletRequest request) {
    return problem(CommonErrorCode.INVALID_INPUT, request);
  }

  @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
  public ResponseEntity<ProblemDetail> handleUnsupportedMediaType(
      HttpMediaTypeNotSupportedException e, HttpServletRequest request) {
    return problem(CommonErrorCode.UNSUPPORTED_MEDIA_TYPE, request);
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
