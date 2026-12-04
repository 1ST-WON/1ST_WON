package com.woncoin.issuer.global.support;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

// 평소에는 실제 시각을 돌려주고, 시각을 고정해야 하는 테스트만 pin으로 멈춘다. 테스트마다 실제 시각으로 되돌린다.
public final class TestClock extends Clock {

  public static final TestClock INSTANCE = new TestClock();

  private volatile Instant pinned;

  private TestClock() {}

  public void pin(Instant instant) {
    this.pinned = instant;
  }

  public void useSystemTime() {
    this.pinned = null;
  }

  @Override
  public ZoneId getZone() {
    return ZoneOffset.UTC;
  }

  @Override
  public Clock withZone(ZoneId zone) {
    return this;
  }

  @Override
  public Instant instant() {
    Instant fixed = pinned;
    return fixed == null ? Instant.now() : fixed;
  }
}
