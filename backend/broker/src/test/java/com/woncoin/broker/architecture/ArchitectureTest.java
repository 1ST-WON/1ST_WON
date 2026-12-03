package com.woncoin.broker.architecture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.woncoin.common.architecture.ArchitectureRules;
import org.junit.jupiter.api.Test;

class ArchitectureTest {

  @Test
  void broker_main_클래스는_아키텍처_규칙을_모두_지킨다() {
    // given
    JavaClasses classes = ArchitectureRules.importMainClasses("com.woncoin.broker");

    // when
    Throwable thrown = catchThrowable(() -> ArchitectureRules.ALL.check(classes));

    // then
    assertThat(classes).isNotEmpty();
    assertThat(thrown).isNull();
  }
}
