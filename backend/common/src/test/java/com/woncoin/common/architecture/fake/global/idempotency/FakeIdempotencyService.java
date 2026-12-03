package com.woncoin.common.architecture.fake.global.idempotency;

import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

public class FakeIdempotencyService {

  @Transactional(propagation = Propagation.MANDATORY)
  public void execute() {}
}
