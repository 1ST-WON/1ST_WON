package com.woncoin.common.architecture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.security.JwtTestTokens;
import org.junit.jupiter.api.Test;

class ArchitectureTest {

  @Test
  void common_main_클래스는_아키텍처_규칙을_모두_지킨다() {
    // given
    JavaClasses classes = ArchitectureRules.importMainClasses("com.woncoin.common");

    // when
    Throwable thrown = catchThrowable(() -> ArchitectureRules.ALL.check(classes));

    // then
    assertThat(classes).isNotEmpty();
    assertThat(thrown).isNull();
  }

  @Test
  void common_검사_대상에서_testFixtures와_테스트_클래스는_빠진다() {
    // given
    String basePackage = "com.woncoin.common";

    // when
    JavaClasses classes = ArchitectureRules.importMainClasses(basePackage);

    // then
    assertThat(classes.contain(BusinessException.class)).isTrue();
    assertThat(classes.contain(ArchitectureRules.class)).isFalse();
    assertThat(classes.contain(JwtTestTokens.class)).isFalse();
    assertThat(classes.contain(ArchitectureRulesTest.class)).isFalse();
  }
}
