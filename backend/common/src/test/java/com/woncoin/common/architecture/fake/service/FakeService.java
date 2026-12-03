package com.woncoin.common.architecture.fake.service;

import com.woncoin.common.architecture.fake.repository.FakeRepository;
import org.springframework.transaction.annotation.Transactional;

@Transactional
public class FakeService {

  private FakeRepository repository;
  private double ratio;

  @Transactional(readOnly = true)
  public void find() {}
}
