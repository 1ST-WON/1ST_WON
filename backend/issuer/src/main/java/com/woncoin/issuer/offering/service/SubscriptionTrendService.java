package com.woncoin.issuer.offering.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.issuer.global.client.BrokerIssuerReportClient;
import com.woncoin.issuer.offering.dto.SubscriptionTrends.BrokerTrend;
import com.woncoin.issuer.offering.dto.SubscriptionTrends.TrendResponse;
import com.woncoin.issuer.report.service.ReportAccessService;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

// from·to는 보여 줄 칸만 고른다. 칸 경계·누적값은 Broker가 공모 시작일 기준으로 고정해 범위를 바꿔 조회해도 같다.
@Service
@RequiredArgsConstructor
public class SubscriptionTrendService {

  // 화면 한 번에 볼 기간을 분기 남짓으로 묶는다. from을 생략하면 이 길이 안에서 기본값을 채운다.
  static final Duration MAX_PERIOD = Duration.ofDays(92);
  private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

  private final ReportAccessService access;
  private final BrokerIssuerReportClient broker;
  private final Clock clock;

  public TrendResponse trends(long userId, UUID offeringId, Instant from, Instant to) {
    if (from != null && to != null && (!from.isBefore(to) || exceedsMaxPeriod(from, to))) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    access.requireActiveUser(userId);
    UUID projectId = broker.project("offerings", offeringId);
    access.requireProject(userId, projectId);
    BrokerTrend trend =
        broker.report(
            "offerings", offeringId, "subscription-trends", projectId, Map.of(), BrokerTrend.class);
    if (trend.opensAt() == null) {
      return new TrendResponse(List.of());
    }
    Instant end =
        to != null ? to : LocalDate.now(clock.withZone(SEOUL)).atStartOfDay(SEOUL).toInstant();
    Instant start = from != null ? from : defaultStart(trend.opensAt(), end);
    if (!start.isBefore(end)) {
      return new TrendResponse(List.of());
    }
    // 직접 준 시작 시각만 상한을 넘을 수 있다. 생략하면 최근 92일로 줄여 채운다.
    if (from != null && exceedsMaxPeriod(start, end)) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    return new TrendResponse(
        trend.items().stream()
            .filter(point -> !point.bucketAt().isBefore(start) && point.bucketAt().isBefore(end))
            .toList());
  }

  private static Instant defaultStart(Instant opensAt, Instant end) {
    Instant opened = LocalDate.ofInstant(opensAt, SEOUL).atStartOfDay(SEOUL).toInstant();
    Instant earliest = end.minus(MAX_PERIOD);
    return opened.isAfter(earliest) ? opened : earliest;
  }

  private static boolean exceedsMaxPeriod(Instant from, Instant to) {
    return Duration.between(from, to).compareTo(MAX_PERIOD) > 0;
  }
}
