package com.woncoin.broker.architecture;

import static org.assertj.core.api.Assertions.assertThat;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.lang.EvaluationResult;
import com.woncoin.broker.archfake.offering.ForbiddenWeb3jUser;
import com.woncoin.broker.blockchain.archfake.AllowedWeb3jUser;
import com.woncoin.common.architecture.ArchitectureRules;
import org.junit.jupiter.api.Test;

class Web3jRuleTest {

  @Test
  void blockchain_패키지_안에서_Web3j를_쓰면_통과한다() {
    // given
    JavaClasses classes = new ClassFileImporter().importClasses(AllowedWeb3jUser.class);

    // when
    EvaluationResult result = ArchitectureRules.WEB3J_ONLY_IN_BLOCKCHAIN.evaluate(classes);

    // then
    assertThat(result.hasViolation()).isFalse();
  }

  @Test
  void blockchain_패키지_밖에서_Web3j를_쓰면_실패한다() {
    // given
    JavaClasses classes = new ClassFileImporter().importClasses(ForbiddenWeb3jUser.class);

    // when
    EvaluationResult result = ArchitectureRules.WEB3J_ONLY_IN_BLOCKCHAIN.evaluate(classes);

    // then
    assertThat(result.hasViolation()).isTrue();
  }
}
