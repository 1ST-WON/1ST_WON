package com.woncoin.mts.global.exception;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.security.AuthErrorCode;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Map;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.validation.BeanPropertyBindingResult;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/mts/__test/errors")
public class TestErrorController {

  private HttpServletResponse lastResponse;

  public HttpServletResponse lastResponse() {
    return lastResponse;
  }

  @GetMapping("/unexpected")
  public void unexpected() {
    throw new IllegalStateException("SELECT password_hash FROM mts.users WHERE login_id = 'inv01'");
  }

  @GetMapping("/checked")
  public void checked() throws IOException {
    throw new IOException("/var/lib/secret/key.pem");
  }

  @GetMapping("/items/{id}")
  public Map<String, Long> item(@PathVariable Long id) {
    return Map.of("id", id);
  }

  @GetMapping("/search")
  public Map<String, Integer> search(@RequestParam int page) {
    return Map.of("page", page);
  }

  @GetMapping("/denied")
  public void denied() {
    throw new AccessDeniedException("denied");
  }

  @GetMapping("/conflict")
  public void conflict() {
    throw new ResponseStatusException(HttpStatus.CONFLICT);
  }

  @GetMapping("/wrapped-status")
  public void wrappedStatus() {
    throw new IllegalStateException(new ResponseStatusException(HttpStatus.CONFLICT));
  }

  @GetMapping("/double-wrapped-status")
  public void doubleWrappedStatus() {
    throw new RuntimeException(
        new IllegalStateException(new ResponseStatusException(HttpStatus.CONFLICT)));
  }

  @GetMapping("/wrapped-annotated")
  public void wrappedAnnotated() {
    throw new IllegalStateException(new AnnotatedStatusException());
  }

  @GetMapping("/double-wrapped-annotated")
  public void doubleWrappedAnnotated() {
    throw new RuntimeException(new IllegalStateException(new AnnotatedStatusException()));
  }

  @GetMapping("/wrapped-plain")
  public void wrappedPlain() {
    throw new RuntimeException(
        "wrapper", new IllegalStateException("SELECT password_hash FROM mts.users"));
  }

  @GetMapping("/wrapped-business")
  public void wrappedBusiness() {
    throw new IllegalStateException(new BusinessException(AuthErrorCode.DUPLICATE_LOGIN_ID));
  }

  @GetMapping("/wrapped-denied")
  public void wrappedDenied() {
    throw new IllegalStateException(new AccessDeniedException("denied"));
  }

  @GetMapping("/committed-stream")
  public void committedStream(HttpServletResponse response) throws IOException {
    lastResponse = response;
    response.getOutputStream().write("partial".getBytes());
    response.flushBuffer();
    throw new IllegalStateException("after commit");
  }

  @GetMapping("/committed-writer")
  public void committedWriter(HttpServletResponse response) throws IOException {
    lastResponse = response;
    response.getWriter().write("partial");
    response.flushBuffer();
    throw new IllegalStateException("after commit");
  }

  @GetMapping("/wrapped-invalid")
  public void wrappedInvalid() throws NoSuchMethodException {
    MethodParameter parameter =
        new MethodParameter(TestErrorController.class.getMethod("wrappedInvalid"), -1);
    throw new IllegalStateException(
        new MethodArgumentNotValidException(
            parameter, new BeanPropertyBindingResult(new Object(), "request")));
  }

  @GetMapping("/wrapped-unsupported-media-type")
  public void wrappedUnsupportedMediaType() {
    throw new IllegalStateException(new HttpMediaTypeNotSupportedException("text/plain"));
  }

  @ResponseStatus(HttpStatus.UNPROCESSABLE_ENTITY)
  static class AnnotatedStatusException extends RuntimeException {}
}
