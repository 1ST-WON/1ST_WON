package com.woncoin.issuer.global.outbox;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

// 실행 여부·주기는 @Scheduled가, 잠금 최대 시간은 @EnableSchedulerLock이 같은 키를 직접 읽는다. 여기서는 시작 검사에 쓴다.
@ConfigurationProperties("issuer.outbox.relay")
public record OutboxRelayProperties(
    int batchSize,
    int maxAttempts,
    Duration initialBackoff,
    Duration maxBackoff,
    Duration batchTimeLimit,
    Duration lockAtMost,
    Duration lockMargin,
    Duration dbTimeout) {}
