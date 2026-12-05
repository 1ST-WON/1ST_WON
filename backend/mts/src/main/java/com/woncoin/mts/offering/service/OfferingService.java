package com.woncoin.mts.offering.service;

import com.woncoin.common.mts.PublicOfferings.Filter;
import com.woncoin.common.mts.PublicOfferings.Offering;
import com.woncoin.common.mts.PublicOfferings.Page;
import com.woncoin.mts.auth.service.AuthService;
import com.woncoin.mts.global.client.BrokerInvestorClient;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class OfferingService {

  private final AuthService auth;
  private final BrokerInvestorClient broker;

  public Page publicOfferings(long actor, Filter filter) {
    auth.me(actor);
    return broker.publicOfferings(filter);
  }

  public Offering publicOffering(long actor, UUID id) {
    auth.me(actor);
    return broker.publicOffering(id);
  }

  public byte[] disclosure(long actor, UUID id) {
    auth.me(actor);
    return broker.offeringDisclosure(id);
  }
}
