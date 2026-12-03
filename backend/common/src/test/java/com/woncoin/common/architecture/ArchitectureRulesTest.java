package com.woncoin.common.architecture;

import static org.assertj.core.api.Assertions.assertThat;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.lang.EvaluationResult;
import com.woncoin.common.architecture.fake.controller.JakartaTransactionalMethodController;
import com.woncoin.common.architecture.fake.controller.RepositoryUsingController;
import com.woncoin.common.architecture.fake.controller.ServiceUsingController;
import com.woncoin.common.architecture.fake.controller.TransactionalMethodController;
import com.woncoin.common.architecture.fake.dto.AllowedDto;
import com.woncoin.common.architecture.fake.dto.LongAmountDto;
import com.woncoin.common.architecture.fake.dto.LongArrayAmountDto;
import com.woncoin.common.architecture.fake.dto.MisplacedEntity;
import com.woncoin.common.architecture.fake.dto.PrimitiveFeeDto;
import com.woncoin.common.architecture.fake.dto.UpperCasePriceDto;
import com.woncoin.common.architecture.fake.entity.AllowedMoneyEntity;
import com.woncoin.common.architecture.fake.entity.BoxedFloatEntity;
import com.woncoin.common.architecture.fake.entity.DoubleArrayEntity;
import com.woncoin.common.architecture.fake.entity.DoubleRateEntity;
import com.woncoin.common.architecture.fake.entity.EqualsHashCodeEntity;
import com.woncoin.common.architecture.fake.entity.ToStringEntity;
import com.woncoin.common.architecture.fake.global.JakartaTransactionalGlobalComponent;
import com.woncoin.common.architecture.fake.global.MisplacedRestController;
import com.woncoin.common.architecture.fake.global.TransactionalGlobalComponent;
import com.woncoin.common.architecture.fake.global.idempotency.FakeIdempotencyService;
import com.woncoin.common.architecture.fake.global.idempotency.IdempotencyController;
import com.woncoin.common.architecture.fake.repository.FakeRepository;
import com.woncoin.common.architecture.fake.service.FakeService;
import com.woncoin.common.architecture.fake.service.JakartaTransactionalService;
import com.woncoin.common.architecture.fake.service.MisplacedSpringDataRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class ArchitectureRulesTest {

  @Test
  void entity와_dto의_금액_필드가_String_BigDecimal_BigInteger_enum이면_통과한다() {
    // given
    JavaClasses classes = importClasses(AllowedMoneyEntity.class, AllowedDto.class);

    // when
    EvaluationResult floating =
        ArchitectureRules.NO_FLOATING_POINT_IN_ENTITY_OR_DTO.evaluate(classes);
    EvaluationResult longMoney = ArchitectureRules.NO_LONG_MONEY_IN_ENTITY_OR_DTO.evaluate(classes);

    // then
    assertThat(floating.hasViolation()).isFalse();
    assertThat(longMoney.hasViolation()).isFalse();
  }

  @Test
  void service_패키지의_double_필드는_금액_규칙_대상이_아니다() {
    // given
    JavaClasses classes = importClasses(FakeService.class);

    // when
    EvaluationResult result =
        ArchitectureRules.NO_FLOATING_POINT_IN_ENTITY_OR_DTO.evaluate(classes);

    // then
    assertThat(result.hasViolation()).isFalse();
  }

  @ParameterizedTest
  @ValueSource(classes = {DoubleRateEntity.class, BoxedFloatEntity.class, DoubleArrayEntity.class})
  void entity나_dto에_double_float_필드나_배열이_있으면_실패한다(Class<?> type) {
    // given
    JavaClasses classes = importClasses(type);

    // when
    EvaluationResult result =
        ArchitectureRules.NO_FLOATING_POINT_IN_ENTITY_OR_DTO.evaluate(classes);

    // then
    assertThat(result.hasViolation()).isTrue();
  }

  @ParameterizedTest
  @ValueSource(
      classes = {
        LongAmountDto.class,
        PrimitiveFeeDto.class,
        UpperCasePriceDto.class,
        LongArrayAmountDto.class
      })
  void 금액_이름의_record_컴포넌트가_long_Long이나_그_배열이면_실패한다(Class<?> type) {
    // given
    JavaClasses classes = importClasses(type);

    // when
    EvaluationResult result = ArchitectureRules.NO_LONG_MONEY_IN_ENTITY_OR_DTO.evaluate(classes);

    // then
    assertThat(result.hasViolation()).isTrue();
  }

  @Test
  void controller가_service를_거쳐_repository를_쓰면_통과한다() {
    // given
    JavaClasses classes =
        importClasses(ServiceUsingController.class, FakeService.class, FakeRepository.class);

    // when
    EvaluationResult result =
        ArchitectureRules.CONTROLLER_DOES_NOT_USE_REPOSITORY.evaluate(classes);

    // then
    assertThat(result.hasViolation()).isFalse();
  }

  @Test
  void controller가_repository에_직접_의존하면_실패한다() {
    // given
    JavaClasses classes = importClasses(RepositoryUsingController.class, FakeRepository.class);

    // when
    EvaluationResult result =
        ArchitectureRules.CONTROLLER_DOES_NOT_USE_REPOSITORY.evaluate(classes);

    // then
    assertThat(result.hasViolation()).isTrue();
  }

  @Test
  void Transactional이_service의_클래스_메서드나_IdempotencyService의_메서드에_있으면_통과한다() {
    // given
    JavaClasses classes =
        importClasses(
            FakeService.class, JakartaTransactionalService.class, FakeIdempotencyService.class);

    // when
    EvaluationResult result = ArchitectureRules.TRANSACTIONAL_ONLY_IN_SERVICE.evaluate(classes);

    // then
    assertThat(result.hasViolation()).isFalse();
  }

  @ParameterizedTest
  @ValueSource(
      classes = {
        TransactionalGlobalComponent.class,
        JakartaTransactionalGlobalComponent.class,
        TransactionalMethodController.class,
        JakartaTransactionalMethodController.class,
        IdempotencyController.class
      })
  void Transactional이_service와_IdempotencyService_밖의_클래스나_메서드에_있으면_실패한다(Class<?> type) {
    // given
    JavaClasses classes = importClasses(type);

    // when
    EvaluationResult result = ArchitectureRules.TRANSACTIONAL_ONLY_IN_SERVICE.evaluate(classes);

    // then
    assertThat(result.hasViolation()).isTrue();
  }

  @Test
  void toString이_없는_Entity와_Entity가_아닌_record는_통과한다() {
    // given
    JavaClasses classes = importClasses(AllowedMoneyEntity.class, AllowedDto.class);

    // when
    EvaluationResult result =
        ArchitectureRules.ENTITY_DOES_NOT_DECLARE_OBJECT_METHODS.evaluate(classes);

    // then
    assertThat(result.hasViolation()).isFalse();
  }

  @Test
  void Entity가_toString을_선언하면_실패한다() {
    // given
    JavaClasses classes = importClasses(ToStringEntity.class);

    // when
    EvaluationResult result =
        ArchitectureRules.ENTITY_DOES_NOT_DECLARE_OBJECT_METHODS.evaluate(classes);

    // then
    assertThat(result.getFailureReport().getDetails()).hasSize(1);
  }

  @Test
  void Entity가_equals와_hashCode를_선언하면_둘_다_실패한다() {
    // given
    JavaClasses classes = importClasses(EqualsHashCodeEntity.class);

    // when
    EvaluationResult result =
        ArchitectureRules.ENTITY_DOES_NOT_DECLARE_OBJECT_METHODS.evaluate(classes);

    // then
    assertThat(result.getFailureReport().getDetails()).hasSize(2);
  }

  @Test
  void controller_repository_entity가_각자의_패키지에_있으면_통과한다() {
    // given
    JavaClasses classes =
        importClasses(ServiceUsingController.class, FakeRepository.class, AllowedMoneyEntity.class);

    // when
    EvaluationResult controller =
        ArchitectureRules.CONTROLLER_IN_CONTROLLER_PACKAGE.evaluate(classes);
    EvaluationResult repository =
        ArchitectureRules.REPOSITORY_IN_REPOSITORY_PACKAGE.evaluate(classes);
    EvaluationResult entity = ArchitectureRules.ENTITY_IN_ENTITY_PACKAGE.evaluate(classes);

    // then
    assertThat(controller.hasViolation()).isFalse();
    assertThat(repository.hasViolation()).isFalse();
    assertThat(entity.hasViolation()).isFalse();
  }

  @Test
  void RestController가_controller_패키지_밖에_있으면_실패한다() {
    // given
    JavaClasses classes = importClasses(MisplacedRestController.class);

    // when
    EvaluationResult result = ArchitectureRules.CONTROLLER_IN_CONTROLLER_PACKAGE.evaluate(classes);

    // then
    assertThat(result.hasViolation()).isTrue();
  }

  @Test
  void Spring_Data_Repository가_repository_패키지_밖에_있으면_실패한다() {
    // given
    JavaClasses classes = importClasses(MisplacedSpringDataRepository.class);

    // when
    EvaluationResult result = ArchitectureRules.REPOSITORY_IN_REPOSITORY_PACKAGE.evaluate(classes);

    // then
    assertThat(result.hasViolation()).isTrue();
  }

  @Test
  void Entity가_entity_패키지_밖에_있으면_실패한다() {
    // given
    JavaClasses classes = importClasses(MisplacedEntity.class);

    // when
    EvaluationResult result = ArchitectureRules.ENTITY_IN_ENTITY_PACKAGE.evaluate(classes);

    // then
    assertThat(result.hasViolation()).isTrue();
  }

  private static JavaClasses importClasses(Class<?>... types) {
    return new ClassFileImporter().importClasses(types);
  }
}
