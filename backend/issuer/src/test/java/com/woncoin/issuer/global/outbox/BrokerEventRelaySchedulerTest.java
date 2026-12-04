package com.woncoin.issuer.global.outbox;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

// application.yml의 기본값을 그대로 읽어 환경 변수가 없을 때 주기 실행이 꺼지는지 본다.
@ExtendWith(OutputCaptureExtension.class)
class BrokerEventRelaySchedulerTest {

  private static final String OFF_LOG = "Broker 편지 전달기가 꺼져 있다";

  private final ApplicationContextRunner runner =
      IssuerYamlContext.runner()
          .withBean(BrokerEventRelay.class, () -> mock(BrokerEventRelay.class))
          .withUserConfiguration(BrokerEventRelayScheduler.class, BrokerEventRelayStatus.class);

  @Test
  void 환경_변수가_없으면_설정값이_false이고_주기_실행이_꺼지며_info_로그를_한_줄_남긴다(CapturedOutput output) {
    // given
    ApplicationContextRunner defaults = runner;

    // when
    // then
    defaults.run(context -> {
      assertThat(context).hasNotFailed().doesNotHaveBean(BrokerEventRelayScheduler.class);
      assertThat(context.getEnvironment().getProperty("issuer.outbox.relay.enabled"))
          .isEqualTo("false");
      assertThat(output.getOut()).containsOnlyOnce(OFF_LOG);
    });
  }

  @Test
  void true일_때만_주기_실행을_켜고_꺼짐_로그를_남기지_않는다(CapturedOutput output) {
    // given
    ApplicationContextRunner enabled =
        runner.withPropertyValues("ISSUER_OUTBOX_RELAY_ENABLED=true");

    // when
    // then
    enabled.run(context -> {
      assertThat(context).hasNotFailed().hasSingleBean(BrokerEventRelayScheduler.class);
      assertThat(context.getEnvironment().getProperty("issuer.outbox.relay.enabled"))
          .isEqualTo("true");
      assertThat(output.getOut()).doesNotContain(OFF_LOG);
    });
  }
}
