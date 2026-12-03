package com.woncoin.common.architecture.fake.controller;

import jakarta.transaction.Transactional;

public class JakartaTransactionalMethodController {

  @Transactional
  public void save() {}
}
