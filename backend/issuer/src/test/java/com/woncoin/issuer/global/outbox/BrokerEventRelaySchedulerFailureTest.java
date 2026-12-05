package com.woncoin.issuer.global.outbox;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.BDDMockito.then;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;

import java.sql.SQLException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.dao.QueryTimeoutException;

@ExtendWith(OutputCaptureExtension.class)
class BrokerEventRelaySchedulerFailureTest {

  private static final String MARKER = "RAW-DB-MARKER";

  private final BrokerEventRelay relay = mock(BrokerEventRelay.class);
  private final BrokerEventRelayScheduler scheduler = new BrokerEventRelayScheduler(relay);

  @Test
  void 전달_실행이_DB_예외로_실패해도_원문_없이_타입과_위치만_남기고_다음_주기에_다시_부른다(CapturedOutput output) {
    // given
    willThrow(new QueryTimeoutException("timeout on " + MARKER, new SQLException(MARKER)))
        .given(relay)
        .deliver();

    // when
    Throwable first = catchThrowable(scheduler::run);
    Throwable second = catchThrowable(scheduler::run);

    // then
    assertThat(first).isNull();
    assertThat(second).isNull();
    then(relay).should(times(2)).deliver();
    assertThat(output)
        .contains("Broker 편지 전달 실행이 실패해 다음 주기에 다시 시도한다")
        .contains("QueryTimeoutException")
        .contains("caused by SQLException")
        .contains("  at ")
        .doesNotContain(MARKER);
  }
}
