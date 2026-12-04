package com.woncoin.issuer.global.outbox;

import static org.assertj.core.api.Assertions.assertThat;

import com.woncoin.issuer.global.client.BrokerClientProperties;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;

class OutboxRelaySettingsTest {

  private final ApplicationContextRunner runner =
      IssuerYamlContext.runner().withUserConfiguration(Properties.class, RelayLockGuard.class);

  @Test
  void 기본값으로는_배치_상한과_한_건_최대_시간과_여유의_합이_잠금_최대_시간보다_짧아_앱이_뜬다() {
    // given
    ApplicationContextRunner defaults = runner;

    // when
    // then
    defaults.run(context -> {
      assertThat(context).hasNotFailed();
      OutboxRelayProperties relay = context.getBean(OutboxRelayProperties.class);
      assertThat(relay.batchTimeLimit()).isEqualTo(Duration.ofMinutes(2));
      assertThat(relay.lockAtMost()).isEqualTo(Duration.ofMinutes(5));
      assertThat(relay.lockMargin()).isEqualTo(Duration.ofSeconds(30));
      assertThat(relay.dbTimeout()).isEqualTo(Duration.ofSeconds(5));
      assertThat(relay.initialBackoff()).isEqualTo(Duration.ofSeconds(5));
      assertThat(relay.maxBackoff()).isEqualTo(Duration.ofMinutes(10));
      assertThat(context.getEnvironment().getProperty("issuer.outbox.relay.poll-delay"))
          .isEqualTo("5s");
    });
  }

  @Test
  void 환경_변수로_준_값이_기본값_대신_적용된다() {
    // given
    ApplicationContextRunner overridden =
        runner.withPropertyValues(
            "ISSUER_OUTBOX_RELAY_POLL_DELAY=7s",
            "ISSUER_OUTBOX_RELAY_INITIAL_BACKOFF=2s",
            "ISSUER_OUTBOX_RELAY_MAX_BACKOFF=1m",
            "ISSUER_OUTBOX_RELAY_BATCH_TIME_LIMIT=30s",
            "ISSUER_OUTBOX_RELAY_LOCK_AT_MOST=2m",
            "ISSUER_OUTBOX_RELAY_LOCK_MARGIN=10s",
            "ISSUER_OUTBOX_RELAY_DB_TIMEOUT=3s");

    // when
    // then
    overridden.run(context -> {
      assertThat(context).hasNotFailed();
      OutboxRelayProperties relay = context.getBean(OutboxRelayProperties.class);
      assertThat(relay.initialBackoff()).isEqualTo(Duration.ofSeconds(2));
      assertThat(relay.maxBackoff()).isEqualTo(Duration.ofMinutes(1));
      assertThat(relay.batchTimeLimit()).isEqualTo(Duration.ofSeconds(30));
      assertThat(relay.lockAtMost()).isEqualTo(Duration.ofMinutes(2));
      assertThat(relay.lockMargin()).isEqualTo(Duration.ofSeconds(10));
      assertThat(relay.dbTimeout()).isEqualTo(Duration.ofSeconds(3));
      assertThat(context.getEnvironment().getProperty("issuer.outbox.relay.poll-delay"))
          .isEqualTo("7s");
    });
  }

  @Test
  void 잠금_최대_시간이_배치_상한과_한_건_최대_시간과_DB_대기_두_번과_여유의_합보다_짧으면_앱이_뜨지_않는다() {
    // given
    ApplicationContextRunner tooShortLock =
        runner.withPropertyValues(
            "ISSUER_OUTBOX_RELAY_BATCH_TIME_LIMIT=2m",
            "ISSUER_OUTBOX_RELAY_LOCK_MARGIN=30s",
            "ISSUER_BROKER_CONNECT_TIMEOUT=3s",
            "ISSUER_BROKER_READ_TIMEOUT=5s",
            "ISSUER_OUTBOX_RELAY_DB_TIMEOUT=5s",
            "ISSUER_OUTBOX_RELAY_LOCK_AT_MOST=160s");

    // when
    // then
    tooShortLock.run(context ->
        assertThat(context)
            .hasFailed()
            .getFailure()
            .rootCause()
            .isInstanceOf(IllegalStateException.class)
            .hasMessageContaining("lock-at-most"));
  }

  @Test
  void 잠금_최대_시간이_합과_딱_같아도_여유가_없어_앱이_뜨지_않는다() {
    // given
    ApplicationContextRunner exact =
        runner.withPropertyValues(
            "ISSUER_OUTBOX_RELAY_BATCH_TIME_LIMIT=2m",
            "ISSUER_OUTBOX_RELAY_LOCK_MARGIN=30s",
            "ISSUER_BROKER_CONNECT_TIMEOUT=3s",
            "ISSUER_BROKER_READ_TIMEOUT=5s",
            "ISSUER_OUTBOX_RELAY_DB_TIMEOUT=5s",
            "ISSUER_OUTBOX_RELAY_LOCK_AT_MOST=168s");

    // when
    // then
    exact.run(context -> assertThat(context).hasFailed());
  }

  @Test
  void 여유가_음수라_합이_줄어도_0_이하_시간_설정이면_앱이_뜨지_않는다() {
    // given
    ApplicationContextRunner negativeMargin =
        runner.withPropertyValues(
            "ISSUER_OUTBOX_RELAY_BATCH_TIME_LIMIT=2m",
            "ISSUER_OUTBOX_RELAY_LOCK_MARGIN=-2m",
            "ISSUER_OUTBOX_RELAY_LOCK_AT_MOST=15s");

    // when
    // then
    negativeMargin.run(context ->
        assertThat(context)
            .hasFailed()
            .getFailure()
            .rootCause()
            .isInstanceOf(IllegalStateException.class)
            .hasMessageContaining("lock-margin"));
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "ISSUER_OUTBOX_RELAY_BATCH_TIME_LIMIT=0s",
        "ISSUER_OUTBOX_RELAY_LOCK_MARGIN=0s",
        "ISSUER_OUTBOX_RELAY_DB_TIMEOUT=0s",
        "ISSUER_OUTBOX_RELAY_DB_TIMEOUT=-1s",
        "ISSUER_OUTBOX_RELAY_LOCK_AT_MOST=-5m",
        "ISSUER_BROKER_CONNECT_TIMEOUT=0s",
        "ISSUER_BROKER_READ_TIMEOUT=-1s"
      })
  void 시간_설정_하나라도_0_이하면_앱이_뜨지_않는다(String setting) {
    // given
    ApplicationContextRunner invalid = runner.withPropertyValues(setting);

    // when
    // then
    invalid.run(context ->
        assertThat(context)
            .hasFailed()
            .getFailure()
            .rootCause()
            .isInstanceOf(IllegalStateException.class));
  }

  @Configuration(proxyBeanMethods = false)
  @EnableConfigurationProperties({OutboxRelayProperties.class, BrokerClientProperties.class})
  static class Properties {}
}
