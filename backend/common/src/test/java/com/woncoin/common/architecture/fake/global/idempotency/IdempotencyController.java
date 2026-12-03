package com.woncoin.common.architecture.fake.global.idempotency;

import org.springframework.transaction.annotation.Transactional;

public class IdempotencyController {

  @Transactional
  public void execute() {}
}
