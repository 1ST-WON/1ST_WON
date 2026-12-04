package com.woncoin.mts.distribution.service;

import com.woncoin.common.mts.InvestorDistributions.Detail;
import com.woncoin.common.mts.InvestorDistributions.Page;
import com.woncoin.common.mts.InvestorDistributions.PageRequest;
import com.woncoin.mts.auth.service.AuthService;
import com.woncoin.mts.global.client.BrokerDistributionClient;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class DistributionReadService {
  private final AuthService auth;
  private final BrokerDistributionClient broker;

  public Page list(long actor, UUID security, int page, int size) {
    var query = new PageRequest(page, size);
    auth.me(actor);
    return broker.list(actor, security, query);
  }

  public Detail detail(long actor, UUID round, UUID security) {
    auth.me(actor);
    return broker.detail(actor, round, security);
  }
}
