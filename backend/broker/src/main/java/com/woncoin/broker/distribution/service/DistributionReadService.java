package com.woncoin.broker.distribution.service;

import com.woncoin.broker.distribution.repository.DistributionReadRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.mts.InvestorDistributions.Detail;
import com.woncoin.common.mts.InvestorDistributions.Page;
import com.woncoin.common.mts.InvestorDistributions.PageRequest;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class DistributionReadService {
  private final DistributionReadRepository repository;

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Page list(long actor, UUID security, int page, int size) {
    var query = new PageRequest(page, size);
    return repository.list(actor, security, query);
  }

  @Transactional(readOnly = true)
  public Detail detail(long actor, UUID round, UUID security) {
    return repository
        .detail(actor, round, security)
        .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
  }
}
