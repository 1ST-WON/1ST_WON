package com.woncoin.common.architecture.fake.service;

import jakarta.transaction.Transactional;

@Transactional
public class JakartaTransactionalService {

  @Transactional
  public void save() {}
}
