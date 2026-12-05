package com.woncoin.broker.issuerreport.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import com.woncoin.broker.issuerreport.dto.IssuerReports.InvestorDay;
import com.woncoin.broker.issuerreport.dto.IssuerReports.TrendPoint;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class SubscriptionTrendBucketsTest {

  private static final LocalDate FIRST = LocalDate.parse("2026-12-01");

  @Test
  void 전체_고유_투자자가_5명_미만이면_빈_목록이다() {
    // given
    List<InvestorDay> rows =
        List.of(row(0, "a", 1), row(1, "b", 1), row(2, "c", 1), row(3, "d", 1));
    // when
    List<TrendPoint> points = SubscriptionTrendBuckets.cumulate(FIRST, day(5), rows);
    // then
    assertThat(points).isEmpty();
  }

  @Test
  void 같은_투자자의_여러_청약은_여러_날에_걸쳐도_한_명으로_센다() {
    // given
    List<InvestorDay> rows =
        List.of(
            row(0, "a", 1),
            row(0, "b", 1),
            row(1, "a", 1),
            row(1, "c", 1),
            row(2, "a", 1),
            row(2, "d", 1),
            row(3, "e", 1));
    // when
    List<TrendPoint> points = SubscriptionTrendBuckets.cumulate(FIRST, day(4), rows);
    // then
    assertThat(points)
        .extracting(TrendPoint::bucketAt, TrendPoint::cumulativeQuantity)
        .containsExactly(tuple(at(0), "7"));
  }

  @Test
  void 칸은_5명이_되는_날_닫고_다음_날부터_새로_세며_5명_미만인_끝_구간은_공개하지_않는다() {
    // given
    List<InvestorDay> rows = closingRows();
    // when
    List<TrendPoint> points = SubscriptionTrendBuckets.cumulate(FIRST, day(7), rows);
    // then
    assertThat(points)
        .extracting(
            TrendPoint::bucketAt, TrendPoint::cumulativeQuantity, TrendPoint::cumulativeAmount)
        .containsExactly(
            tuple(at(0), "5", "50"), tuple(at(2), "55", "550"), tuple(at(5), "555", "5550"));
  }

  @Test
  void 끝_구간에_한_명이_더해진_날에도_공개된_칸은_그대로다() {
    // given
    List<InvestorDay> rows = closingRows();
    List<TrendPoint> before = SubscriptionTrendBuckets.cumulate(FIRST, day(6), until(rows, 6));
    // when
    List<TrendPoint> after = SubscriptionTrendBuckets.cumulate(FIRST, day(7), until(rows, 7));
    // then
    assertThat(after).isEqualTo(before);
  }

  @Test
  void 끝_구간이_5명에_도달한_날에는_새_칸만_더해지고_앞_칸은_그대로다() {
    // given
    List<InvestorDay> rows = new ArrayList<>(closingRows());
    for (String id : List.of("q", "r", "s", "t")) rows.add(row(7, id, 1));
    List<TrendPoint> before = SubscriptionTrendBuckets.cumulate(FIRST, day(7), until(rows, 7));
    // when
    List<TrendPoint> after = SubscriptionTrendBuckets.cumulate(FIRST, day(8), until(rows, 8));
    // then
    assertThat(after).hasSize(before.size() + 1).startsWith(before.toArray(TrendPoint[]::new));
    assertThat(after.getLast())
        .extracting(
            TrendPoint::bucketAt, TrendPoint::cumulativeQuantity, TrendPoint::cumulativeAmount)
        .containsExactly(at(6), "1559", "15590");
  }

  @Test
  void 청약이_없는_날도_칸으로_세어_뒤_칸과_합친다() {
    // given
    List<InvestorDay> rows =
        List.of(row(0, "a", 1), row(2, "b", 1), row(2, "c", 1), row(4, "d", 1), row(4, "e", 1));
    // when
    List<TrendPoint> points = SubscriptionTrendBuckets.cumulate(FIRST, day(6), rows);
    // then
    assertThat(points)
        .extracting(TrendPoint::bucketAt, TrendPoint::cumulativeQuantity)
        .containsExactly(tuple(at(0), "5"));
  }

  @Test
  void 정확히_5명이면_혼자_칸이_되고_4명이면_합친다() {
    // given
    List<InvestorDay> rows = new ArrayList<>();
    for (String id : List.of("a", "b", "c", "d", "e")) rows.add(row(0, id, 1));
    for (String id : List.of("f", "g", "h", "i")) rows.add(row(1, id, 1));
    rows.add(row(2, "j", 1));
    // when
    List<TrendPoint> points = SubscriptionTrendBuckets.cumulate(FIRST, day(3), rows);
    // then
    assertThat(points)
        .extracting(TrendPoint::bucketAt, TrendPoint::cumulativeQuantity)
        .containsExactly(tuple(at(0), "5"), tuple(at(1), "10"));
  }

  @Test
  void 수량이_78자리여도_자릿값을_잃지_않는다() {
    // given
    String big = "1" + "0".repeat(77);
    List<InvestorDay> rows = new ArrayList<>();
    for (String id : List.of("a", "b", "c", "d", "e")) {
      rows.add(
          new InvestorDay(
              FIRST, uuid(id), new BigInteger(big), new BigDecimal("99999999999999999999")));
    }
    // when
    List<TrendPoint> points = SubscriptionTrendBuckets.cumulate(FIRST, day(1), rows);
    // then
    assertThat(points.getFirst().cumulativeQuantity()).isEqualTo("5" + "0".repeat(77));
    assertThat(points.getFirst().cumulativeAmount()).isEqualTo("499999999999999999995");
  }

  private static List<InvestorDay> closingRows() {
    List<InvestorDay> rows = new ArrayList<>();
    rows.addAll(List.of(row(0, "a", 1), row(0, "b", 1)));
    rows.addAll(List.of(row(1, "c", 1), row(1, "d", 1), row(1, "e", 1)));
    rows.add(row(2, "f", 10));
    rows.addAll(List.of(row(3, "g", 10), row(3, "h", 10)));
    rows.addAll(List.of(row(4, "i", 10), row(4, "j", 10)));
    rows.addAll(
        List.of(
            row(5, "k", 100),
            row(5, "l", 100),
            row(5, "m", 100),
            row(5, "n", 100),
            row(5, "o", 100)));
    rows.add(row(6, "p", 1000));
    return rows;
  }

  private static List<InvestorDay> until(List<InvestorDay> rows, int endOffset) {
    return rows.stream().filter(row -> row.day().isBefore(day(endOffset))).toList();
  }

  private static InvestorDay row(int day, String investor, long quantity) {
    return new InvestorDay(
        day(day),
        uuid(investor),
        BigInteger.valueOf(quantity),
        BigDecimal.valueOf(quantity).multiply(BigDecimal.TEN));
  }

  private static LocalDate day(int offset) {
    return FIRST.plusDays(offset);
  }

  private static Instant at(int offset) {
    return day(offset).atStartOfDay(ZoneId.of("Asia/Seoul")).toInstant();
  }

  private static UUID uuid(String name) {
    return UUID.nameUUIDFromBytes(name.getBytes());
  }
}
