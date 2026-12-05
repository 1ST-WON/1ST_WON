package com.woncoin.common.exception;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.sql.SQLException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@ExtendWith(OutputCaptureExtension.class)
class GlobalExceptionHandlerLogTest {

  private static final String MARKER = "RAW-DB-MARKER";

  private final MockMvc mockMvc =
      MockMvcBuilders.standaloneSetup(new FailingController())
          .setControllerAdvice(new GlobalExceptionHandler())
          .build();

  @Test
  void 처리하지_못한_DB_예외는_500이고_로그에_원문_없이_타입과_위치만_남긴다(CapturedOutput output) throws Exception {
    // given
    var request = get("/db-failure");

    // when
    var result = mockMvc.perform(request);

    // then
    expectProblem(result, 500, "COMMON-999");
    assertThat(output)
        .contains("처리하지 못한 예외: GET /db-failure")
        .contains("DataIntegrityViolationException")
        .contains("caused by SQLException")
        .contains("at " + FailingController.class.getName() + ".fail:")
        .doesNotContain(MARKER);
  }

  @RestController
  static class FailingController {
    @GetMapping("/db-failure")
    String fail() {
      throw new DataIntegrityViolationException(
          "Key (login_id)=(" + MARKER + ") already exists", new SQLException(MARKER));
    }
  }
}
