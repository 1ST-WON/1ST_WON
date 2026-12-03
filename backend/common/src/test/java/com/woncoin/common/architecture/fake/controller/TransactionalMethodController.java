package com.woncoin.common.architecture.fake.controller;

import org.springframework.transaction.annotation.Transactional;

public class TransactionalMethodController {

  @Transactional
  public void save() {}
}
