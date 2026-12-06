package com.woncoin.broker.projectreview;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.woncoin.broker.projectreview.repository.ProjectReviewRepository;
import com.woncoin.broker.projectreview.service.ReviewApplyingSender;
import com.woncoin.common.integration.DeliveryResult;
import com.woncoin.common.integration.EventSender;
import com.woncoin.common.integration.IntegrationEvent;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import tools.jackson.databind.json.JsonMapper;

class ReviewApplyingSenderTest {

  private final EventSender delegate = Mockito.mock(EventSender.class);
  private final ProjectReviewRepository reviews = Mockito.mock(ProjectReviewRepository.class);
  private final ReviewApplyingSender sender = new ReviewApplyingSender(delegate, reviews);
  private final UUID reviewId = UUID.randomUUID();

  private IntegrationEvent event(String type) {
    return new IntegrationEvent(
        UUID.randomUUID(),
        type,
        UUID.randomUUID().toString(),
        Instant.parse("2026-12-05T00:00:00Z"),
        JsonMapper.builder()
            .build()
            .readTree("{\"reviewId\":\"%s\",\"sequence\":3}".formatted(reviewId)));
  }

  @Test
  void Issuer가_받은_심사_결정은_그_뒤에_Broker_상태에_반영한다() {
    // given
    IntegrationEvent event = event("PROJECT_REVIEW_STATUS_CHANGED");
    when(delegate.send(event)).thenReturn(DeliveryResult.delivered());

    // when
    DeliveryResult result = sender.send(event);

    // then
    assertThat(result).isEqualTo(DeliveryResult.delivered());
    verify(reviews).applyPending(reviewId, 3L);
  }

  @Test
  void 전달이_실패하면_Broker_상태를_바꾸지_않는다() {
    // given
    IntegrationEvent event = event("PROJECT_REVIEW_STATUS_CHANGED");
    when(delegate.send(event)).thenReturn(DeliveryResult.retry("HTTP_503"));

    // when
    sender.send(event);

    // then
    verify(reviews, never()).applyPending(any(), anyLong());
  }

  @Test
  void 거절된_편지도_Broker_상태를_바꾸지_않는다() {
    // given
    IntegrationEvent event = event("PROJECT_REVIEW_STATUS_CHANGED");
    when(delegate.send(event)).thenReturn(DeliveryResult.rejected("HTTP_422"));

    // when
    sender.send(event);

    // then
    verify(reviews, never()).applyPending(any(), anyLong());
  }

  @Test
  void 심사와_상관없는_편지는_전달만_한다() {
    // given
    IntegrationEvent event = event("COMPANY_REGISTRATION_DECIDED");
    when(delegate.send(event)).thenReturn(DeliveryResult.delivered());

    // when
    sender.send(event);

    // then
    verify(reviews, never()).applyPending(any(), anyLong());
  }
}
