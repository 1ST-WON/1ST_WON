package com.woncoin.broker.projectreview.service;

import com.woncoin.broker.global.outbox.CompanyDecisionRelayConfig;
import com.woncoin.broker.projectreview.repository.ProjectReviewRepository;
import com.woncoin.common.integration.DeliveryResult;
import com.woncoin.common.integration.DeliveryResult.Outcome;
import com.woncoin.common.integration.EventSender;
import com.woncoin.common.integration.IntegrationEvent;
import java.util.UUID;
import lombok.RequiredArgsConstructor;

// 심사 결정은 Issuer가 받은 뒤에야 Broker 심사 상태에 반영한다. 반영 중 DB 오류로 예외가 나면 릴레이가 같은 편지를 다시 보내고,
// Issuer는 이미 받은 편지를 중복으로 응답하므로 여기서 다시 반영한다.
@RequiredArgsConstructor
public class ReviewApplyingSender implements EventSender {

  private final EventSender delegate;
  private final ProjectReviewRepository reviews;

  @Override
  public boolean ready() {
    return delegate.ready();
  }

  @Override
  public DeliveryResult send(IntegrationEvent event) {
    DeliveryResult result = delegate.send(event);
    if (result.outcome() == Outcome.DELIVERED
        && CompanyDecisionRelayConfig.PROJECT_REVIEW_STATUS_CHANGED.equals(event.eventType())) {
      reviews.applyPending(
          UUID.fromString(event.payload().path("reviewId").asString()),
          event.payload().path("sequence").asLong());
    }
    return result;
  }
}
