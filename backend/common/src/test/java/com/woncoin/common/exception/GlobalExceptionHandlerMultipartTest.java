package com.woncoin.common.exception;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.multipart.MultipartFile;

@ExtendWith(OutputCaptureExtension.class)
class GlobalExceptionHandlerMultipartTest {

  private static final String PARSER_DETAIL = "boundary-missing-raw-request-fragment";

  private final MockMvc mockMvc =
      MockMvcBuilders.standaloneSetup(new MultipartController())
          .setControllerAdvice(new GlobalExceptionHandler())
          .build();

  @Test
  void 업로드_크기_제한을_넘으면_400_COMMON_001이다() throws Exception {
    // given
    MockMultipartFile file = new MockMultipartFile("file", new byte[] {1});

    // when
    ResultActions result = mockMvc.perform(multipart("/too-large").file(file));

    // then
    expectProblem(result, 400, "COMMON-001");
  }

  @Test
  void 필수_파트가_없으면_400_COMMON_001이다() throws Exception {
    // given
    MockMultipartFile other = new MockMultipartFile("other", new byte[] {1});

    // when
    ResultActions result = mockMvc.perform(multipart("/required-part").file(other));

    // then
    expectProblem(result, 400, "COMMON-001");
  }

  @Test
  void 경계_누락_같은_multipart_파싱_오류는_400_COMMON_001이고_파서_메시지를_응답과_로그에_남기지_않는다(CapturedOutput output)
      throws Exception {
    // given
    MockMultipartFile file = new MockMultipartFile("file", new byte[] {1});

    // when
    ResultActions result = mockMvc.perform(multipart("/malformed").file(file));

    // then
    expectProblem(result, 400, "COMMON-001")
        .andExpect(content().string(not(containsString(PARSER_DETAIL))));
    assertThat(output).doesNotContain(PARSER_DETAIL);
  }

  @RestController
  static class MultipartController {

    @PostMapping("/too-large")
    void tooLarge() {
      throw new MaxUploadSizeExceededException(10);
    }

    @PostMapping("/malformed")
    void malformed() {
      throw new MultipartException("Failed to parse multipart servlet request: " + PARSER_DETAIL);
    }

    @PostMapping("/required-part")
    @ResponseStatus(HttpStatus.CREATED)
    void requiredPart(@RequestPart("file") MultipartFile file) {}
  }
}
