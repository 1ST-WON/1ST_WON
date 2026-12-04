package com.woncoin.issuer.global.security;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

class BrokerEventTokenTest {

  private static final String VALID = "a".repeat(32);
  private static final String OUTBOUND = "b".repeat(40);

  @Test
  void 보이는_ASCII_32자_이상이고_보내는_토큰과_다르면_쓸_수_있다() {
    // given
    String inbound = VALID;

    // when
    boolean usable = BrokerEventToken.usable(inbound, OUTBOUND);

    // then
    assertThat(usable).isTrue();
  }

  @ParameterizedTest
  @MethodSource("unusable")
  void 짧거나_보이지_않는_문자가_있거나_보내는_토큰과_같으면_쓸_수_없다(String inbound, String outbound) {
    // given
    // when
    boolean usable = BrokerEventToken.usable(inbound, outbound);

    // then
    assertThat(usable).isFalse();
  }

  static Stream<Arguments> unusable() {
    return Stream.of(
        Arguments.of(null, OUTBOUND),
        Arguments.of("", OUTBOUND),
        Arguments.of("a".repeat(31), OUTBOUND),
        Arguments.of("a".repeat(31) + " ", OUTBOUND),
        Arguments.of("a".repeat(31) + "가", OUTBOUND),
        Arguments.of("a".repeat(31) + "\t", OUTBOUND),
        Arguments.of(OUTBOUND, OUTBOUND));
  }
}
