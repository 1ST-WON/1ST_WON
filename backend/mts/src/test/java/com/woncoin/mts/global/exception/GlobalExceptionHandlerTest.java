package com.woncoin.mts.global.exception;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.mts.global.security.SecurityTestConfig;
import com.woncoin.mts.global.security.TestTokens;
import jakarta.servlet.ServletException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.web.util.WebUtils;

@WebMvcTest(controllers = TestErrorController.class, properties = "jwt.secret=" + TestTokens.SECRET)
@Import(SecurityTestConfig.class)
@ExtendWith(OutputCaptureExtension.class)
class GlobalExceptionHandlerTest {

  private static final String BASE_URL = "/api/v1/mts/__test/errors";
  private static final String DETAIL = "일시적인 오류가 발생했습니다. 잠시 후 다시 시도하세요.";

  @Autowired private MockMvc mockMvc;
  @Autowired private TestErrorController testErrorController;

  @Test
  void 처리기가_없는_실행_예외는_500_COMMON_999이고_응답과_로그에_예외_원문이_없고_로그에는_타입과_위치가_남는다(CapturedOutput output)
      throws Exception {
    // given
    String url = BASE_URL + "/unexpected";

    // when
    ResultActions result = perform(get(url));

    // then
    expectProblem(result, 500, "COMMON-999")
        .andExpect(jsonPath("$.title").value("Internal Server Error"))
        .andExpect(jsonPath("$.detail").value(DETAIL))
        .andExpect(jsonPath("$.instance").value(url))
        .andExpect(header().doesNotExist(HttpHeaders.WWW_AUTHENTICATE))
        .andExpect(content().string(not(containsString("SELECT"))))
        .andExpect(content().string(not(containsString("IllegalState"))))
        .andExpect(content().string(not(containsString("trace"))));
    assertThat(output)
        .contains("IllegalStateException", "at " + TestErrorController.class.getName(), url)
        .doesNotContain("SELECT password_hash FROM mts.users");
  }

  @Test
  void 처리기가_없는_검사_예외도_500_COMMON_999이고_응답에는_예외_내용이_없다() throws Exception {
    // given
    String url = BASE_URL + "/checked";

    // when
    ResultActions result = perform(get(url));

    // then
    expectProblem(result, 500, "COMMON-999")
        .andExpect(jsonPath("$.detail").value(DETAIL))
        .andExpect(content().string(not(containsString("secret"))))
        .andExpect(content().string(not(containsString("IOException"))));
  }

  @Test
  void 없는_경로는_500이_아니라_원래처럼_404다() throws Exception {
    // given
    String url = "/api/v1/mts/__test/none";

    // when
    ResultActions result = perform(get(url));

    // then
    result
        .andExpect(status().isNotFound())
        .andExpect(content().string(not(containsString("COMMON-999"))));
  }

  @Test
  void 지원하지_않는_HTTP_메서드는_500이_아니라_원래처럼_405와_Allow_헤더다() throws Exception {
    // given
    String url = BASE_URL + "/unexpected";

    // when
    ResultActions result = perform(post(url));

    // then
    result
        .andExpect(status().isMethodNotAllowed())
        .andExpect(header().string(HttpHeaders.ALLOW, containsString("GET")))
        .andExpect(content().string(not(containsString("COMMON-999"))));
  }

  @ParameterizedTest
  @CsvSource({"/items/abc, 400", "/search, 400", "/conflict, 409"})
  void 스프링이_상태를_정하던_예외는_500이_아니라_원래_상태다(String path, int expectedStatus) throws Exception {
    // given
    String url = BASE_URL + path;

    // when
    ResultActions result = perform(get(url));

    // then
    result
        .andExpect(status().is(expectedStatus))
        .andExpect(content().string(not(containsString("COMMON-999"))));
  }

  @ParameterizedTest
  @CsvSource({
    "/wrapped-status, 409",
    "/double-wrapped-status, 409",
    "/wrapped-annotated, 422",
    "/double-wrapped-annotated, 422"
  })
  void 원인_체인_안에_상태_코드가_있는_예외는_500이_아니라_그_상태_코드다(String path, int expectedStatus) throws Exception {
    // given
    String url = BASE_URL + path;

    // when
    ResultActions result = perform(get(url));

    // then
    result
        .andExpect(status().is(expectedStatus))
        .andExpect(content().string(not(containsString("COMMON-999"))));
  }

  @Test
  void 원인_체인에_상태_정보가_없는_예외는_500_COMMON_999이고_원인_내용은_응답에_없다() throws Exception {
    // given
    String url = BASE_URL + "/wrapped-plain";

    // when
    ResultActions result = perform(get(url));

    // then
    expectProblem(result, 500, "COMMON-999")
        .andExpect(jsonPath("$.detail").value(DETAIL))
        .andExpect(content().string(not(containsString("SELECT"))))
        .andExpect(content().string(not(containsString("wrapper"))))
        .andExpect(content().string(not(containsString("IllegalState"))));
  }

  @Test
  void 원인_체인_안의_BusinessException은_500이_아니라_그_에러_코드다() throws Exception {
    // given
    String url = BASE_URL + "/wrapped-business";

    // when
    ResultActions result = perform(get(url));

    // then
    expectProblem(result, 409, "AUTH-006");
  }

  @Test
  void 원인_체인_안의_권한_예외는_500이_아니라_403_COMMON_003이다() throws Exception {
    // given
    String url = BASE_URL + "/wrapped-denied";

    // when
    ResultActions result = perform(get(url));

    // then
    expectProblem(result, 403, "COMMON-003");
  }

  @ParameterizedTest
  @ValueSource(strings = {"/committed-stream", "/committed-writer"})
  void 응답이_이미_커밋된_뒤의_예외는_오류_본문을_덧붙이지_않고_원래_예외를_그대로_던진다(String path, CapturedOutput output) {
    // given
    String url = BASE_URL + path;

    // when
    Throwable thrown = catchThrowable(() -> perform(get(url)));

    // then
    assertThat(thrown)
        .isInstanceOf(ServletException.class)
        .rootCause()
        .isInstanceOf(IllegalStateException.class)
        .hasMessage("after commit");
    MockHttpServletResponse response =
        WebUtils.getNativeResponse(
            testErrorController.lastResponse(), MockHttpServletResponse.class);
    assertThat(response).isNotNull();
    assertThat(response.isCommitted()).isTrue();
    assertThat(response.getContentAsByteArray()).asString().isEqualTo("partial");
    assertThat(output).doesNotContain("Failure in @ExceptionHandler", "COMMON-999");
  }

  @Test
  void 원인_체인_안의_입력_검증_오류는_500이_아니라_400_COMMON_001이다() throws Exception {
    // given
    String url = BASE_URL + "/wrapped-invalid";

    // when
    ResultActions result = perform(get(url));

    // then
    expectProblem(result, 400, "COMMON-001");
  }

  @Test
  void 원인_체인_안의_지원하지_않는_요청_형식은_500이_아니라_415_COMMON_002다() throws Exception {
    // given
    String url = BASE_URL + "/wrapped-unsupported-media-type";

    // when
    ResultActions result = perform(get(url));

    // then
    expectProblem(result, 415, "COMMON-002");
  }

  @Test
  void 컨트롤러에서_난_권한_예외는_500이_아니라_원래처럼_403_COMMON_003이다() throws Exception {
    // given
    String url = BASE_URL + "/denied";

    // when
    ResultActions result = perform(get(url));

    // then
    expectProblem(result, 403, "COMMON-003");
  }

  private ResultActions perform(MockHttpServletRequestBuilder request) throws Exception {
    return mockMvc.perform(
        request.header(HttpHeaders.AUTHORIZATION, "Bearer " + TestTokens.valid()));
  }
}
