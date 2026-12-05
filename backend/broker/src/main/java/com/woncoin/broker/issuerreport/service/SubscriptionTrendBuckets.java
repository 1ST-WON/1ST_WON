package com.woncoin.broker.issuerreport.service;

import com.woncoin.broker.issuerreport.dto.IssuerReports.InvestorDay;
import com.woncoin.broker.issuerreport.dto.IssuerReports.TrendPoint;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

// 칸의 고유 투자자가 적으면 그 칸의 수량·금액으로 개인 청약을 짐작할 수 있어, 5명이 되는 날에야 칸을 닫고 공개한다.
// 5명이 안 된 끝 구간은 앞 칸에 붙이지 않고 숨긴다. 붙이면 날이 지날 때 공개한 칸 값이 바뀌어 그 차이로 개인 청약이 드러난다.
// 같은 투자자는 여러 날·여러 건·여러 계좌여도 한 칸 안에서 한 명이다.
final class SubscriptionTrendBuckets {

  static final int MIN_INVESTORS = 5;
  private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

  private SubscriptionTrendBuckets() {}

  // firstDay부터 endDay 전날까지 하루씩 앞으로만 쌓는다. 청약이 없는 날도 열린 칸에 포함한다.
  static List<TrendPoint> cumulate(LocalDate firstDay, LocalDate endDay, List<InvestorDay> rows) {
    Map<LocalDate, List<InvestorDay>> byDay =
        rows.stream()
            .collect(
                Collectors.groupingBy(row -> row.day().isBefore(firstDay) ? firstDay : row.day()));
    List<Bucket> buckets = new ArrayList<>();
    Bucket open = null;
    for (LocalDate day = firstDay; day.isBefore(endDay); day = day.plusDays(1)) {
      if (open == null) {
        open = new Bucket(day.atStartOfDay(SEOUL).toInstant());
      }
      open.addAll(byDay.getOrDefault(day, List.of()));
      if (open.investors.size() >= MIN_INVESTORS) {
        buckets.add(open);
        open = null;
      }
    }
    List<TrendPoint> points = new ArrayList<>();
    BigInteger quantity = BigInteger.ZERO;
    BigDecimal amount = BigDecimal.ZERO;
    for (Bucket bucket : buckets) {
      quantity = quantity.add(bucket.quantity);
      amount = amount.add(bucket.amount);
      points.add(new TrendPoint(bucket.startsAt, quantity.toString(), amount.toPlainString()));
    }
    return points;
  }

  private static final class Bucket {
    private final Instant startsAt;
    private final Set<UUID> investors = new HashSet<>();
    private BigInteger quantity = BigInteger.ZERO;
    private BigDecimal amount = BigDecimal.ZERO;

    private Bucket(Instant startsAt) {
      this.startsAt = startsAt;
    }

    private void addAll(List<InvestorDay> rows) {
      for (InvestorDay row : rows) {
        investors.add(row.investor());
        quantity = quantity.add(row.quantity());
        amount = amount.add(row.amount());
      }
    }
  }
}
