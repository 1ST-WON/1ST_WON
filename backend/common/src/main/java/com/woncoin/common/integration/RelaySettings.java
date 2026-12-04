package com.woncoin.common.integration;

import java.time.Duration;

// 실패할 때마다 다음 시도까지 기다리는 시간을 두 배로 늘리되 상한에서 멈춘다. batchTimeLimit은 한 번 실행에서 새 편지를 보내기 시작할 수 있는 시간이고,
// dbTimeout은 전달기의 DB 호출 하나가 잠금·실행을 기다리는 상한이다.
public record RelaySettings(
    int batchSize,
    int maxAttempts,
    Duration initialBackoff,
    Duration maxBackoff,
    Duration batchTimeLimit,
    Duration dbTimeout) {

  public RelaySettings {
    if (batchSize < 1 || maxAttempts < 1) {
      throw new IllegalArgumentException("batchSize and maxAttempts must be positive");
    }
    if (initialBackoff == null
        || maxBackoff == null
        || !initialBackoff.isPositive()
        || initialBackoff.compareTo(maxBackoff) > 0) {
      throw new IllegalArgumentException("backoff must be positive and not exceed maxBackoff");
    }
    if (batchTimeLimit == null || !batchTimeLimit.isPositive()) {
      throw new IllegalArgumentException("batchTimeLimit must be positive");
    }
    if (dbTimeout == null || !dbTimeout.isPositive()) {
      throw new IllegalArgumentException("dbTimeout must be positive");
    }
  }

  public Duration backoffAfter(int attempts) {
    Duration delay = initialBackoff;
    for (int i = 1; i < attempts && delay.compareTo(maxBackoff) < 0; i++) {
      delay = delay.multipliedBy(2);
    }
    return delay.compareTo(maxBackoff) > 0 ? maxBackoff : delay;
  }
}
