package com.woncoin.common.idempotency;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.BDDMockito.then;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

@ExtendWith(MockitoExtension.class)
class IdempotencyServiceTest {

  @Mock private JdbcClient jdbc;
  private final ObjectMapper mapper = JsonMapper.builder().build();

  @ParameterizedTest
  @NullSource
  @ValueSource(
      strings = {
        "",
        "Issuer",
        "1issuer",
        "issuer.users",
        "issuer; DROP TABLE x",
        "is suer",
        "\"x\""
      })
  void 스키마_이름이_소문자_식별자가_아니면_만들_수_없다(String schema) {
    // given
    String invalidSchema = schema;

    // when
    Throwable thrown = catchThrowable(() -> new IdempotencyService(invalidSchema, jdbc, mapper));

    // then
    assertThat(thrown).isInstanceOf(IllegalArgumentException.class);
  }

  @Test
  void 스키마_이름이_63자를_넘으면_만들_수_없다() {
    // given
    String schema = "a".repeat(64);

    // when
    Throwable thrown = catchThrowable(() -> new IdempotencyService(schema, jdbc, mapper));

    // then
    assertThat(thrown).isInstanceOf(IllegalArgumentException.class);
  }

  @ParameterizedTest
  @MethodSource("invalidKeys")
  void 멱등_키가_없거나_비었거나_255자를_넘으면_COMMON_001이고_DB를_쓰지_않는다(String key) {
    // given
    IdempotencyService service = new IdempotencyService("issuer", jdbc, mapper);

    // when
    Throwable thrown =
        catchThrowable(() ->
            service.execute(
                "1",
                "/api/v1/companies",
                key,
                "body",
                HttpStatus.CREATED,
                String.class,
                () -> "result"));

    // then
    assertThat(thrown)
        .isInstanceOfSatisfying(
            BusinessException.class,
            e -> assertThat(e.getErrorCode()).isEqualTo(CommonErrorCode.INVALID_INPUT));
    then(jdbc).shouldHaveNoInteractions();
  }

  @ParameterizedTest
  @MethodSource("invalidKeys")
  void 키_형식만_먼저_검사해도_같은_COMMON_001이다(String key) {
    // given
    String invalidKey = key;

    // when
    Throwable thrown = catchThrowable(() -> IdempotencyService.requireValidKey(invalidKey));

    // then
    assertThat(thrown)
        .isInstanceOfSatisfying(
            BusinessException.class,
            e -> assertThat(e.getErrorCode()).isEqualTo(CommonErrorCode.INVALID_INPUT));
  }

  @ParameterizedTest
  @MethodSource("validKeys")
  void 키가_1자에서_255자면_먼저_검사를_통과한다(String key) {
    // given
    String validKey = key;

    // when
    Throwable thrown = catchThrowable(() -> IdempotencyService.requireValidKey(validKey));

    // then
    assertThat(thrown).isNull();
  }

  static Stream<String> validKeys() {
    return Stream.of("k", " k ", "k".repeat(255));
  }

  static Stream<String> invalidKeys() {
    return Stream.of(null, "", "   ", "k".repeat(256));
  }
}
