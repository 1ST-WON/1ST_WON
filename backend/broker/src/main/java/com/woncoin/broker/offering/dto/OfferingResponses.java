package com.woncoin.broker.offering.dto;

import com.woncoin.broker.offering.dto.OfferingRequests.SubscriptionStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class OfferingResponses {

  private OfferingResponses() {}

  public record Created(UUID offeringId, String status, long version) {}

  public record Published(UUID offeringId, String status, Instant publicAt) {}

  public record Subscription(UUID subscriptionId, String quantity, SubscriptionStatus status) {}

  public record Subscriptions(List<Subscription> items, int page, int size, long totalCount) {}
}
