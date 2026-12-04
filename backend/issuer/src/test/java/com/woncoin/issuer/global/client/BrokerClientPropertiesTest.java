package com.woncoin.issuer.global.client;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

class BrokerClientPropertiesTest {

  // application.yml과 같은 placeholder로 환경 변수를 읽어 .env의 빈 값·지정 값이 어떻게 바인딩되는지 본다.
  private final ApplicationContextRunner runner =
      new ApplicationContextRunner()
          .withUserConfiguration(BrokerClientConfig.class)
          .withBean(Validator.class, () -> Validation.buildDefaultValidatorFactory().getValidator())
          .withPropertyValues(
              "broker.api-url=http://127.0.0.1:8082",
              "broker.connect-timeout=${ISSUER_BROKER_CONNECT_TIMEOUT:3s}",
              "broker.read-timeout=${ISSUER_BROKER_READ_TIMEOUT:5s}");

  @Test
  void 제한_시간_환경_변수가_키만_있고_값이_비면_기본값_연결_3초_읽기_5초다() {
    // given
    ApplicationContextRunner emptyValues =
        runner.withPropertyValues("ISSUER_BROKER_CONNECT_TIMEOUT=", "ISSUER_BROKER_READ_TIMEOUT=");

    // when
    // then
    emptyValues.run(context -> {
      assertThat(context).hasNotFailed();
      BrokerClientProperties properties = context.getBean(BrokerClientProperties.class);
      assertThat(properties.connectTimeout()).isEqualTo(Duration.ofSeconds(3));
      assertThat(properties.readTimeout()).isEqualTo(Duration.ofSeconds(5));
    });
  }

  @Test
  void 제한_시간_환경_변수에_값이_있으면_그_값이_바인딩된다() {
    // given
    ApplicationContextRunner custom =
        runner.withPropertyValues(
            "ISSUER_BROKER_CONNECT_TIMEOUT=700ms", "ISSUER_BROKER_READ_TIMEOUT=1500ms");

    // when
    // then
    custom.run(context -> {
      assertThat(context).hasNotFailed();
      BrokerClientProperties properties = context.getBean(BrokerClientProperties.class);
      assertThat(properties.connectTimeout()).isEqualTo(Duration.ofMillis(700));
      assertThat(properties.readTimeout()).isEqualTo(Duration.ofMillis(1500));
    });
  }
}
