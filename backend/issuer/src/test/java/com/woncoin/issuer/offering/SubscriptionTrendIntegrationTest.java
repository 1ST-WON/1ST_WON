package com.woncoin.issuer.offering;

import static com.woncoin.common.exception.ProblemExpectations.expectProblem;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.woncoin.issuer.global.client.FakeBroker;
import com.woncoin.issuer.global.support.IssuerApiTestSupport;
import com.woncoin.issuer.global.support.TestClock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.test.json.JsonCompareMode;
import org.springframework.test.web.servlet.ResultActions;

// 청약 추이(CEO-013). 칸 경계와 누적값은 Broker가 공모 시작일 기준으로 정하고, Issuer는 보여 줄 범위만 고른다.
class SubscriptionTrendIntegrationTest extends IssuerApiTestSupport {

  private static final UUID OFFERING = UUID.fromString("0f000000-0000-4000-8000-000000000001");
  private static final String PROJECT_PATH = INTERNAL + "offerings/" + OFFERING + "/project";
  private static final String TRENDS = INTERNAL + "offerings/" + OFFERING + "/subscription-trends";
  private static final String URL = "/api/v1/offerings/" + OFFERING + "/subscription-trends";
  private static final Instant NOW = Instant.parse("2026-12-10T03:00:00Z");
  private static final String OPENS_AT = "2026-11-30T15:00:00Z";
  private static final String BUCKETS =
      "["
          + bucket("2026-11-30T15:00:00Z", "10", "100000")
          + ","
          + bucket("2026-12-03T15:00:00Z", "25", "250000")
          + ","
          + bucket("2026-12-06T15:00:00Z", "40", "400000")
          + "]";

  private long me;

  @BeforeEach
  void member() {
    TestClock.INSTANCE.pin(NOW);
    me = createUser("ceo01", "ACTIVE");
    UUID project = createProject(createCompany(me), "APPROVED", null);
    BROKER.json(PROJECT_PATH, "{\"projectId\":\"" + project + "\"}");
  }

  @Test
  void 기간을_주지_않으면_공모_시작일부터_어제까지의_칸을_돌려주고_Broker에_사업_헤더를_보낸다() throws Exception {
    // given
    BROKER.json(TRENDS, trend(OPENS_AT, BUCKETS));

    // when
    ResultActions result = getAs(me, URL + "?granularity=DAY");

    // then
    result
        .andExpect(status().isOk())
        .andExpect(content().json("{\"items\":" + BUCKETS + "}", JsonCompareMode.STRICT));
    FakeBroker.Recorded call = BROKER.requests().getLast();
    assertThat(call.path()).isEqualTo(TRENDS);
    assertThat(call.query()).isNull();
    assertThat(call.projectHeader()).isNotNull();
  }

  @Test
  void 기간을_바꿔_두_번_조회해도_겹치는_칸의_경계와_누적값이_같다() throws Exception {
    // given
    BROKER.json(TRENDS, trend(OPENS_AT, BUCKETS));

    // when
    String early = body(getAs(me, URL + "?from=2026-11-30T15:00:00Z&to=2026-12-04T00:00:00Z"));
    String late = body(getAs(me, URL + "?from=2026-12-03T15:00:00Z&to=2026-12-09T15:00:00Z"));

    // then
    List<Map<String, Object>> earlyItems = JsonPath.read(early, "$.items");
    List<Map<String, Object>> lateItems = JsonPath.read(late, "$.items");
    assertThat(earlyItems)
        .extracting(item -> item.get("bucketAt"))
        .containsExactly("2026-11-30T15:00:00Z", "2026-12-03T15:00:00Z");
    assertThat(lateItems)
        .extracting(item -> item.get("bucketAt"))
        .containsExactly("2026-12-03T15:00:00Z", "2026-12-06T15:00:00Z");
    assertThat(earlyItems.getLast()).isEqualTo(lateItems.getFirst());
    assertThat(lateItems.getFirst())
        .containsEntry("cumulativeQuantity", "25")
        .containsEntry("cumulativeAmount", "250000");
  }

  @Test
  void 시작이_92일보다_오래된_공모를_기간_없이_조회하면_최근_92일_칸만_200이다() throws Exception {
    // given
    BROKER.json(
        TRENDS,
        trend(
            "2026-08-31T15:00:00Z",
            "["
                + bucket("2026-08-31T15:00:00Z", "5", "50000")
                + ","
                + bucket("2026-09-07T15:00:00Z", "10", "100000")
                + ","
                + bucket("2026-09-08T15:00:00Z", "15", "150000")
                + ","
                + bucket("2026-12-06T15:00:00Z", "20", "200000")
                + "]"));

    // when
    ResultActions result = getAs(me, URL);

    // then
    result
        .andExpect(status().isOk())
        .andExpect(
            content()
                .json(
                    "{\"items\":["
                        + bucket("2026-09-08T15:00:00Z", "15", "150000")
                        + ","
                        + bucket("2026-12-06T15:00:00Z", "20", "200000")
                        + "]}",
                    JsonCompareMode.STRICT));
  }

  @ParameterizedTest
  @ValueSource(
      strings = {"from=2026-09-07T15:00:00Z&to=2026-12-09T15:00:00Z", "from=2026-09-07T15:00:00Z"})
  void 직접_준_범위가_92일을_넘으면_400이다(String query) throws Exception {
    // given
    BROKER.json(TRENDS, trend("2026-08-31T15:00:00Z", BUCKETS));

    // when
    ResultActions result = getAs(me, URL + "?" + query);

    // then
    expectProblem(result, 400, "COMMON-001");
  }

  @Test
  void 직접_준_범위가_정확히_92일이면_받는다() throws Exception {
    // given
    BROKER.json(TRENDS, trend("2026-08-31T15:00:00Z", BUCKETS));

    // when
    ResultActions result = getAs(me, URL + "?from=2026-09-08T15:00:00Z&to=2026-12-09T15:00:00Z");

    // then
    result
        .andExpect(status().isOk())
        .andExpect(content().json("{\"items\":" + BUCKETS + "}", JsonCompareMode.STRICT));
  }

  @Test
  void 공모_일정이_없으면_빈_목록이다() throws Exception {
    // given
    BROKER.json(TRENDS, "{\"opensAt\":null,\"items\":[]}");

    // when
    ResultActions result = getAs(me, URL);

    // then
    result
        .andExpect(status().isOk())
        .andExpect(content().json("{\"items\":[]}", JsonCompareMode.STRICT));
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "granularity=HOUR",
        "granularity=day",
        "from=2026-12-02T00:00:00Z&to=2026-12-02T00:00:00Z",
        "from=2026-12-03T00:00:00Z&to=2026-12-02T00:00:00Z",
        "from=2026-12-01",
        "to=yesterday"
      })
  void 단위가_DAY가_아니거나_기간_형식과_순서가_틀리면_400이고_Broker를_부르지_않는다(String query) throws Exception {
    // given
    BROKER.reset();

    // when
    ResultActions result = getAs(me, URL + "?" + query);

    // then
    expectProblem(result, 400, "COMMON-001");
    assertThat(BROKER.requests()).isEmpty();
  }

  @Test
  void 남의_사업_공모와_없는_공모는_같은_404이고_추이는_묻지_않는다() throws Exception {
    // given
    UUID foreign = createProject(createCompany(createUser("ceo02", "ACTIVE")), "APPROVED", null);
    BROKER.json(PROJECT_PATH, "{\"projectId\":\"" + foreign + "\"}");

    // when
    ResultActions foreignResult = getAs(me, URL);
    ResultActions missing =
        getAs(me, "/api/v1/offerings/" + UUID.randomUUID() + "/subscription-trends");

    // then
    expectProblem(foreignResult, 404, "COMMON-004");
    expectProblem(missing, 404, "COMMON-004");
    assertThat(BROKER.requests()).extracting(FakeBroker.Recorded::path).doesNotContain(TRENDS);
  }

  @Test
  void 비활성은_403이고_없는_사용자는_401이며_Broker를_부르지_않는다() throws Exception {
    // given
    long inactive = createUser("ceo03", "INACTIVE");

    // when
    ResultActions blocked = getAs(inactive, URL);
    ResultActions missing = getAs(999L, URL);

    // then
    expectProblem(blocked, 403, "AUTH-002");
    expectProblem(missing, 401, "AUTH-004");
    assertThat(BROKER.requests()).isEmpty();
  }

  @Test
  void Broker가_일시_장애면_503이고_칸_형식이_틀리면_500이다() throws Exception {
    // given
    BROKER.reply(TRENDS, 503, "application/json", "{}");
    ResultActions unavailable = getAs(me, URL);
    BROKER.json(TRENDS, trend(OPENS_AT, "[" + bucket("2026-11-30T15:00:00Z", "1.5", "1") + "]"));

    // when
    ResultActions malformed = getAs(me, URL);

    // then
    expectProblem(unavailable, 503, "COMMON-009");
    expectProblem(malformed, 500, "COMMON-999");
    assertThat(BROKER.requests())
        .extracting(FakeBroker.Recorded::path, FakeBroker.Recorded::method)
        .contains(tuple(TRENDS, "GET"));
  }

  private static String trend(String opensAt, String items) {
    return "{\"opensAt\":\"" + opensAt + "\",\"items\":" + items + "}";
  }

  private static String bucket(String bucketAt, String quantity, String amount) {
    return "{\"bucketAt\":\""
        + bucketAt
        + "\",\"cumulativeQuantity\":\""
        + quantity
        + "\",\"cumulativeAmount\":\""
        + amount
        + "\"}";
  }
}
