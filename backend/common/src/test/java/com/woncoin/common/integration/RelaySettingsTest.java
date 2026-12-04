package com.woncoin.common.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

class RelaySettingsTest {

  private final RelaySettings settings =
      new RelaySettings(
          20,
          10,
          Duration.ofSeconds(5),
          Duration.ofMinutes(1),
          Duration.ofMinutes(2),
          Duration.ofSeconds(5));

  @Test
  void 실패할_때마다_대기_시간이_두_배가_된다() {
    // given
    Stream<Integer> attempts = Stream.of(1, 2, 3, 4);

    // when
    Stream<Duration> delays = attempts.map(settings::backoffAfter);

    // then
    assertThat(delays)
        .containsExactly(
            Duration.ofSeconds(5),
            Duration.ofSeconds(10),
            Duration.ofSeconds(20),
            Duration.ofSeconds(40));
  }

  @Test
  void 대기_시간은_상한을_넘지_않고_횟수가_커도_넘치지_않는다() {
    // given
    Stream<Integer> attempts = Stream.of(5, 64, Integer.MAX_VALUE);

    // when
    Stream<Duration> delays = attempts.map(settings::backoffAfter);

    // then
    assertThat(delays).containsOnly(Duration.ofMinutes(1));
  }

  @ParameterizedTest
  @MethodSource("invalidSettings")
  void 설정값이_범위를_벗어나면_앱이_뜨지_않는다(
      int batchSize,
      int maxAttempts,
      Duration initialBackoff,
      Duration maxBackoff,
      Duration batchTimeLimit,
      Duration dbTimeout) {
    // given
    // when
    // then
    assertThatThrownBy(() ->
            new RelaySettings(
                batchSize, maxAttempts, initialBackoff, maxBackoff, batchTimeLimit, dbTimeout))
        .isInstanceOf(IllegalArgumentException.class);
  }

  static Stream<Arguments> invalidSettings() {
    Duration second = Duration.ofSeconds(1);
    return Stream.of(
        Arguments.of(0, 10, second, second, second, second),
        Arguments.of(20, 0, second, second, second, second),
        Arguments.of(20, 10, null, second, second, second),
        Arguments.of(20, 10, second, null, second, second),
        Arguments.of(20, 10, Duration.ZERO, second, second, second),
        Arguments.of(20, 10, Duration.ofSeconds(2), second, second, second),
        Arguments.of(20, 10, second, second, null, second),
        Arguments.of(20, 10, second, second, Duration.ZERO, second),
        Arguments.of(20, 10, second, second, second, null),
        Arguments.of(20, 10, second, second, second, Duration.ZERO),
        Arguments.of(20, 10, second, second, second, Duration.ofMillis(-1)));
  }
}
