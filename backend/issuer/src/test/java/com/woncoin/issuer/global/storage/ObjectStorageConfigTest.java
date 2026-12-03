package com.woncoin.issuer.global.storage;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

class ObjectStorageConfigTest {

  private final ApplicationContextRunner runner =
      new ApplicationContextRunner()
          .withUserConfiguration(ObjectStorageConfig.class)
          .withPropertyValues(
              "storage.connect-timeout=2s",
              "storage.api-call-attempt-timeout=10s",
              "storage.api-call-timeout=25s");

  @Test
  void 환경변수가_없으면_application_yml의_로컬_기본값으로_뜬다() {
    // given
    ApplicationContextRunner withApplicationYml =
        new ApplicationContextRunner()
            .withUserConfiguration(ObjectStorageConfig.class)
            .withInitializer(new ConfigDataApplicationContextInitializer());

    // when
    // then
    withApplicationYml.run(context -> {
      assertThat(context).hasNotFailed().hasSingleBean(ObjectStorage.class);
      assertThat(context.getBean(ObjectStorageProperties.class))
          .isEqualTo(
              new ObjectStorageProperties(
                  "http://localhost:9000",
                  "us-east-1",
                  "issuer-documents",
                  "",
                  "",
                  true,
                  Duration.ofSeconds(2),
                  Duration.ofSeconds(10),
                  Duration.ofSeconds(25)));
    });
  }

  @Test
  void endpoint와_키가_비어도_AWS_기본값과_기본_자격증명_체인으로_뜬다() {
    // given
    ApplicationContextRunner empty =
        runner.withPropertyValues(
            "storage.endpoint=",
            "storage.region=us-east-1",
            "storage.bucket=issuer-documents",
            "storage.access-key=",
            "storage.secret-key=",
            "storage.path-style-access=false");

    // when
    // then
    empty.run(context -> assertThat(context).hasNotFailed().hasSingleBean(ObjectStorage.class));
  }

  @ParameterizedTest
  @ValueSource(strings = {"storage.access-key=app-user", "storage.secret-key=app-secret"})
  void 접근_키와_비밀_키_중_하나만_있으면_시작에_실패한다(String onlyOne) {
    // given
    ApplicationContextRunner partial =
        runner.withPropertyValues(
            "storage.region=us-east-1", "storage.bucket=issuer-documents", onlyOne);

    // when
    // then
    partial.run(context ->
        assertThat(context)
            .getFailure()
            .rootCause()
            .hasMessageContaining("storage.access-key와 storage.secret-key"));
  }

  @ParameterizedTest
  @ValueSource(strings = {"storage.bucket=", "storage.region="})
  void 버킷이나_리전이_비면_시작에_실패한다(String blank) {
    // given
    ApplicationContextRunner missing =
        runner.withPropertyValues(
            "storage.region=us-east-1", "storage.bucket=issuer-documents", blank);

    // when
    // then
    missing.run(context ->
        assertThat(context)
            .getFailure()
            .hasStackTraceContaining(blank.substring("storage.".length(), blank.length() - 1))
            .hasStackTraceContaining("NotBlank"));
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "storage.connect-timeout=",
        "storage.api-call-attempt-timeout=",
        "storage.api-call-timeout="
      })
  void 제한_시간_설정이_비면_시작에_실패한다(String blank) {
    // given
    ApplicationContextRunner missing =
        runner.withPropertyValues(
            "storage.region=us-east-1", "storage.bucket=issuer-documents", blank);

    // when
    // then
    missing.run(context -> assertThat(context).getFailure().hasStackTraceContaining("NotNull"));
  }

  @Test
  void toString에는_접근_키와_비밀_키가_드러나지_않는다() {
    // given
    ObjectStorageProperties properties =
        new ObjectStorageProperties(
            "http://localhost:9000",
            "us-east-1",
            "issuer-documents",
            "visible-access-key",
            "visible-secret-key",
            true,
            Duration.ofSeconds(2),
            Duration.ofSeconds(10),
            Duration.ofSeconds(25));

    // when
    String text = properties.toString();

    // then
    assertThat(text)
        .doesNotContain("visible-access-key")
        .doesNotContain("visible-secret-key")
        .contains("issuer-documents");
  }
}
