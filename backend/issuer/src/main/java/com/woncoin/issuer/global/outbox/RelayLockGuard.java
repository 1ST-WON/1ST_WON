package com.woncoin.issuer.global.outbox;

import com.woncoin.issuer.global.client.BrokerClientProperties;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.stereotype.Component;

// 마지막 편지는 배치 상한 직전에 보내기 시작해 연결·읽기 타임아웃과 결과 기록의 DB 대기까지 걸릴 수 있고, 실행 시작의 조회도 DB를 기다린다.
// 그때까지 잠금이 남아 있지 않으면 다른 서버가 잠금을 잡고 같은 편지를 다시 보낸다. 설정이 이 관계를 어기면 앱을 띄우지 않는다.
// 식: lock-at-most > batch-time-limit + connect + read + db-timeout × DB_CALLS + lock-margin
// 0 이하 값이 섞이면 합이 줄어 식을 통과할 수 있어 모든 시간 설정이 양수인지 먼저 본다.
@Component
public class RelayLockGuard {

  // 편지 한 통 기준 DB 호출 수: 실행 시작의 조회 1 + 결과 기록 1.
  static final int DB_CALLS = 2;

  public RelayLockGuard(OutboxRelayProperties relay, BrokerClientProperties broker) {
    Map<String, Duration> durations = new LinkedHashMap<>();
    durations.put("issuer.outbox.relay.batch-time-limit", relay.batchTimeLimit());
    durations.put("broker.connect-timeout", broker.connectTimeout());
    durations.put("broker.read-timeout", broker.readTimeout());
    durations.put("issuer.outbox.relay.db-timeout", relay.dbTimeout());
    durations.put("issuer.outbox.relay.lock-margin", relay.lockMargin());
    durations.put("issuer.outbox.relay.lock-at-most", relay.lockAtMost());
    durations.forEach((name, value) -> {
      if (value == null || !value.isPositive()) {
        throw new IllegalStateException(name + "(" + value + ") must be positive");
      }
    });
    Duration required =
        relay
            .batchTimeLimit()
            .plus(broker.connectTimeout())
            .plus(broker.readTimeout())
            .plus(relay.dbTimeout().multipliedBy(DB_CALLS))
            .plus(relay.lockMargin());
    if (relay.lockAtMost().compareTo(required) <= 0) {
      throw new IllegalStateException(
          "issuer.outbox.relay.lock-at-most(%s) must be longer than batch-time-limit + broker connect/read timeout + db-timeout x %d + lock-margin (%s)"
              .formatted(relay.lockAtMost(), DB_CALLS, required));
    }
  }
}
