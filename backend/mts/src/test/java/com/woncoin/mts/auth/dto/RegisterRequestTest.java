package com.woncoin.mts.auth.dto;

import static org.assertj.core.api.Assertions.assertThat;

import com.woncoin.common.validation.MaxUtf8Bytes;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import java.util.Set;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

class RegisterRequestTest {

  private static ValidatorFactory factory;
  private static Validator validator;

  @BeforeAll
  static void setUp() {
    factory = Validation.buildDefaultValidatorFactory();
    validator = factory.getValidator();
  }

  @AfterAll
  static void tearDown() {
    factory.close();
  }

  @Test
  void password가_UTF_8로_72바이트면_바이트_제약은_통과한다() {
    // given
    String password = "가".repeat(24);

    // when
    Set<ConstraintViolation<RegisterRequest>> violations =
        validator.validateValue(RegisterRequest.class, "password", password);

    // then
    assertThat(violations).noneMatch(RegisterRequestTest::isByteLimitViolation);
  }

  @Test
  void password가_UTF_8로_72바이트를_넘으면_바이트_제약에_걸린다() {
    // given
    String password = "a1" + "가".repeat(24);

    // when
    Set<ConstraintViolation<RegisterRequest>> violations =
        validator.validateValue(RegisterRequest.class, "password", password);

    // then
    assertThat(violations).anyMatch(RegisterRequestTest::isByteLimitViolation);
  }

  @Test
  void toString에는_비밀번호와_이름_평문_대신_가림값이_나온다() {
    // given
    RegisterRequest request = new RegisterRequest("inv01", "password1", "홍길동");

    // when
    String text = request.toString();

    // then
    assertThat(text)
        .doesNotContain("password1", "홍길동")
        .contains("loginId=inv01", "password=****", "name=****");
  }

  private static boolean isByteLimitViolation(ConstraintViolation<?> violation) {
    return violation.getConstraintDescriptor().getAnnotation() instanceof MaxUtf8Bytes limit
        && limit.value() == 72;
  }
}
