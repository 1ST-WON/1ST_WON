package com.woncoin.issuer.global.client;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.logging.LogFields;
import com.woncoin.issuer.report.dto.IssuerReports.Events;
import com.woncoin.issuer.report.dto.IssuerReports.Issuance;
import com.woncoin.issuer.report.dto.IssuerReports.Rights;
import com.woncoin.issuer.report.dto.IssuerReports.Trading;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.slf4j.MDC;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;

@ExtendWith(OutputCaptureExtension.class)
class BrokerIssuerReportClientTest {

  private static final String TOKEN = "test-only-issuer-broker-token-0123456789";
  private static final UUID SECURITY = UUID.fromString("11111111-2222-3333-4444-555555555555");
  private static final UUID PROJECT = UUID.fromString("66666666-7777-8888-9999-000000000000");
  private static final String PROJECT_PATH =
      "/api/v1/internal/issuer/securities/" + SECURITY + "/project";
  private static final String ISSUANCE_PATH =
      "/api/v1/internal/issuer/securities/" + SECURITY + "/issuance-results";
  private static final String ISSUANCE_JSON =
      "{\"issuanceStatus\":\"COMPLETED\",\"issuedQuantity\":\"10000\","
          + "\"reconciledAt\":\"2026-12-01T00:00:00Z\"}";

  private static final String RIGHTS_PATH =
      "/api/v1/internal/issuer/securities/" + SECURITY + "/overview";
  private static final String EVENTS_PATH =
      "/api/v1/internal/issuer/securities/" + SECURITY + "/rights-events";
  private static final String TRADING_PATH =
      "/api/v1/internal/issuer/securities/" + SECURITY + "/trading-summary";
  private static final String MARKER = "RAWBROKERBODYMARKER";

  private static final FakeBroker BROKER = FakeBroker.start();
  private static final Validator VALIDATOR =
      Validation.buildDefaultValidatorFactory().getValidator();

  @AfterAll
  static void stop() {
    BROKER.close();
  }

  @BeforeEach
  void reset() {
    BROKER.reset();
  }

  @Test
  void 정상_응답이면_토큰과_프로젝트_헤더와_쿼리를_실어_보내고_본문을_돌려준다() {
    // given
    BROKER.json(ISSUANCE_PATH, ISSUANCE_JSON);
    Map<String, Object> query = new LinkedHashMap<>();
    query.put("asOf", Instant.parse("2026-12-01T00:00:00Z"));

    // when
    Issuance result =
        client().report("securities", SECURITY, "issuance-results", PROJECT, query, Issuance.class);

    // then
    assertThat(result)
        .isEqualTo(new Issuance("COMPLETED", "10000", Instant.parse("2026-12-01T00:00:00Z")));
    FakeBroker.Recorded request = BROKER.requests().getFirst();
    assertThat(request.method()).isEqualTo("GET");
    assertThat(request.authorization()).isEqualTo("Bearer " + TOKEN);
    assertThat(request.projectHeader()).isEqualTo(PROJECT.toString());
    assertThat(request.query()).isEqualTo("asOf=2026-12-01T00:00:00Z");
  }

  @Test
  void 프로젝트_확인_응답의_projectId를_돌려준다() {
    // given
    BROKER.json(PROJECT_PATH, "{\"projectId\":\"" + PROJECT + "\"}");

    // when
    UUID project = client().project("securities", SECURITY);

    // then
    assertThat(project).isEqualTo(PROJECT);
    assertThat(BROKER.requests().getFirst().projectHeader()).isNull();
  }

  @Test
  void Broker가_404면_404_COMMON_004다() {
    // given
    BROKER.reply(PROJECT_PATH, 404, "application/problem+json", "{\"code\":\"COMMON-004\"}");

    // when
    Throwable thrown = catchThrowable(() -> client().project("securities", SECURITY));

    // then
    assertErrorCode(thrown, CommonErrorCode.NOT_FOUND);
  }

  @ParameterizedTest
  @ValueSource(ints = {400, 401, 403, 405, 409})
  void Broker가_404가_아닌_4xx면_설정_오류_500_COMMON_999이고_error_로그에_경로와_상태만_남긴다(
      int status, CapturedOutput output) {
    // given
    BROKER.reply(ISSUANCE_PATH, status, "application/problem+json", "{\"code\":\"X\"}");

    // when
    Throwable thrown = catchThrowable(this::issuance);

    // then
    assertErrorCode(thrown, CommonErrorCode.INTERNAL_ERROR);
    assertThat(output)
        .contains("ERROR")
        .contains(ISSUANCE_PATH)
        .contains("status=" + status)
        .doesNotContain(TOKEN);
  }

  @ParameterizedTest
  @ValueSource(ints = {429, 500, 502, 503, 504})
  void Broker가_5xx나_429면_일시_장애_503_COMMON_009이고_warn_로그에_경로와_상태만_남긴다(
      int status, CapturedOutput output) {
    // given
    BROKER.reply(ISSUANCE_PATH, status, "application/problem+json", "{\"code\":\"X\"}");

    // when
    Throwable thrown = catchThrowable(this::issuance);

    // then
    assertErrorCode(thrown, CommonErrorCode.SERVICE_UNAVAILABLE);
    assertThat(output)
        .contains("WARN")
        .contains(ISSUANCE_PATH)
        .contains("status=" + status)
        .doesNotContain(TOKEN);
  }

  @Test
  void 리다이렉트는_따라가지_않고_500_COMMON_999다() {
    // given
    String target = "/api/v1/internal/issuer/redirected";
    BROKER.redirect(ISSUANCE_PATH, BROKER.url() + target);
    BROKER.json(target, ISSUANCE_JSON);

    // when
    Throwable thrown = catchThrowable(this::issuance);

    // then
    assertErrorCode(thrown, CommonErrorCode.INTERNAL_ERROR);
    assertThat(BROKER.requests())
        .extracting(FakeBroker.Recorded::path)
        .containsExactly(ISSUANCE_PATH);
  }

  // 닫은 포트는 그 사이 다른 프로세스가 잡을 수 있고, 바인딩만 한 소켓은 OS마다 달라(macOS는 SYN을 버려 연결 제한 시간까지 기다린다)
  // 확실하지 않다. 0번 포트에는 어떤 프로세스도 listen할 수 없어 연결이 OS와 관계없이 즉시 실패한다.
  @Test
  void 연결이_실패하면_503_COMMON_009이고_원인_예외를_담는다(CapturedOutput output) {
    // given
    BrokerIssuerReportClient client =
        new BrokerIssuerReportClient(
            properties("http://127.0.0.1:0", TOKEN, Duration.ofSeconds(5)), VALIDATOR);

    // when
    long started = System.nanoTime();
    Throwable thrown = catchThrowable(() -> client.project("securities", SECURITY));
    Duration elapsed = Duration.ofNanos(System.nanoTime() - started);

    // then
    assertErrorCode(thrown, CommonErrorCode.SERVICE_UNAVAILABLE);
    assertThat(thrown.getCause()).isNotNull();
    assertThat(elapsed).isLessThan(Duration.ofSeconds(2));
    assertThat(output).contains("WARN").contains(PROJECT_PATH).doesNotContain(TOKEN);
  }

  @Test
  void 읽기_제한_시간을_넘기면_설정값_안에_503_COMMON_009로_끝난다() {
    // given
    BROKER.delayed(ISSUANCE_PATH, Duration.ofSeconds(5), ISSUANCE_JSON);
    BrokerIssuerReportClient client =
        new BrokerIssuerReportClient(
            properties(BROKER.url(), TOKEN, Duration.ofMillis(300)), VALIDATOR);

    // when
    long started = System.nanoTime();
    Throwable thrown =
        catchThrowable(() ->
            client.report(
                "securities", SECURITY, "issuance-results", PROJECT, Map.of(), Issuance.class));
    Duration elapsed = Duration.ofNanos(System.nanoTime() - started);

    // then
    assertErrorCode(thrown, CommonErrorCode.SERVICE_UNAVAILABLE);
    assertThat(thrown.getCause()).isNotNull();
    assertThat(elapsed).isLessThan(Duration.ofSeconds(2));
  }

  @Test
  void 헤더를_받은_뒤_본문이_읽기_제한보다_오래_멈추면_설정값_안에_503_COMMON_009로_끝난다(CapturedOutput output) {
    // given
    BROKER.stalledBody(ISSUANCE_PATH, Duration.ofSeconds(5), ISSUANCE_JSON);
    BrokerIssuerReportClient client =
        new BrokerIssuerReportClient(
            properties(BROKER.url(), TOKEN, Duration.ofMillis(300)), VALIDATOR);

    // when
    long started = System.nanoTime();
    Throwable thrown =
        catchThrowable(() ->
            client.report(
                "securities", SECURITY, "issuance-results", PROJECT, Map.of(), Issuance.class));
    Duration elapsed = Duration.ofNanos(System.nanoTime() - started);

    // then
    assertErrorCode(thrown, CommonErrorCode.SERVICE_UNAVAILABLE);
    assertThat(elapsed).isLessThan(Duration.ofSeconds(2));
    assertThat(output).contains("WARN").contains(ISSUANCE_PATH);
  }

  @ParameterizedTest
  @CsvSource({"404, NOT_FOUND", "429, SERVICE_UNAVAILABLE", "500, SERVICE_UNAVAILABLE"})
  void 오류_응답은_Content_Type이_깨져_있어도_상태_코드로_분류한다(int status, CommonErrorCode expected) {
    // given
    BROKER.reply(ISSUANCE_PATH, status, "application/", "{}");

    // when
    Throwable thrown = catchThrowable(this::issuance);

    // then
    assertErrorCode(thrown, expected);
  }

  @Test
  void 성공_응답의_Content_Type이_깨져_있으면_500_COMMON_999다() {
    // given
    BROKER.reply(ISSUANCE_PATH, 200, "application/", ISSUANCE_JSON);

    // when
    Throwable thrown = catchThrowable(this::issuance);

    // then
    assertErrorCode(thrown, CommonErrorCode.INTERNAL_ERROR);
  }

  @ParameterizedTest
  @CsvSource(
      delimiter = '|',
      value = {
        "400|application/problem+json|{\"detail\":\"RAWBROKERBODYMARKER\"}|INTERNAL_ERROR",
        "503|text/plain|RAWBROKERBODYMARKER|SERVICE_UNAVAILABLE",
        "200|application/json|{\"issuanceStatus\": RAWBROKERBODYMARKER}|INTERNAL_ERROR",
        "200|application/json|{\"issuanceStatus\":\"RAWBROKERBODYMARKER\"}|INTERNAL_ERROR",
        "200|text/html|<p>RAWBROKERBODYMARKER</p>|INTERNAL_ERROR"
      })
  void 예외_체인과_로그에_Broker_응답_원문을_담지_않는다(
      int status,
      String contentType,
      String body,
      CommonErrorCode expected,
      CapturedOutput output) {
    // given
    BROKER.reply(ISSUANCE_PATH, status, contentType, body);

    // when
    Throwable thrown = catchThrowable(this::issuance);

    // then
    assertErrorCode(thrown, expected);
    for (Throwable t = thrown; t != null; t = t.getCause()) {
      assertThat(String.valueOf(t.getMessage())).doesNotContain(MARKER);
      assertThat(t.toString()).doesNotContain(MARKER);
      for (Throwable suppressed : t.getSuppressed()) {
        assertThat(suppressed.toString()).doesNotContain(MARKER);
      }
    }
    assertThat(output).doesNotContain(MARKER);
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "{\"securityId\":\"11111111-2222-3333-4444-555555555555\",\"lifecycleStatus\":\"ISSUED\",\"outstandingQuantity\":\"1\",\"confirmedAt\":null}",
        "{\"securityId\":\"11111111-2222-3333-4444-555555555555\",\"lifecycleStatus\":\"ISSUED\",\"outstandingQuantity\":\"1\",\"holderCount\":null,\"confirmedAt\":null}"
      })
  void holderCount가_없거나_null이면_500_COMMON_999다(String body) {
    // given
    BROKER.json(RIGHTS_PATH, body);

    // when
    Throwable thrown = catchThrowable(() -> rights());

    // then
    assertErrorCode(thrown, CommonErrorCode.INTERNAL_ERROR);
  }

  @Test
  void holderCount가_0이면_숫자_0을_돌려준다() {
    // given
    BROKER.json(
        RIGHTS_PATH,
        "{\"securityId\":\""
            + SECURITY
            + "\",\"lifecycleStatus\":\"ISSUED\","
            + "\"outstandingQuantity\":\"0\",\"holderCount\":0,\"confirmedAt\":null}");

    // when
    Rights result = rights();

    // then
    assertThat(result.holderCount()).isZero();
  }

  @ParameterizedTest
  @ValueSource(strings = {"", ",\"totalCount\":null"})
  void totalCount가_없거나_null이면_500_COMMON_999다(String totalCount) {
    // given
    BROKER.json(EVENTS_PATH, "{\"items\":[],\"page\":0,\"size\":20" + totalCount + "}");

    // when
    Throwable thrown = catchThrowable(() -> events());

    // then
    assertErrorCode(thrown, CommonErrorCode.INTERNAL_ERROR);
  }

  @Test
  void totalCount가_0이면_숫자_0을_돌려준다() {
    // given
    BROKER.json(EVENTS_PATH, "{\"items\":[],\"page\":0,\"size\":20,\"totalCount\":0}");

    // when
    Events result = events();

    // then
    assertThat(result.totalCount()).isZero();
  }

  @ParameterizedTest
  @ValueSource(strings = {"", "\"tradeCount\":null,"})
  void tradeCount가_없거나_null이면_500_COMMON_999다(String tradeCount) {
    // given
    BROKER.json(
        TRADING_PATH, "{" + tradeCount + "\"tradedQuantity\":\"0\",\"confirmedQuantity\":\"0\"}");

    // when
    Throwable thrown = catchThrowable(() -> trading());

    // then
    assertErrorCode(thrown, CommonErrorCode.INTERNAL_ERROR);
  }

  @Test
  void tradeCount가_0이면_숫자_0을_돌려준다() {
    // given
    BROKER.json(
        TRADING_PATH, "{\"tradeCount\":0,\"tradedQuantity\":\"0\",\"confirmedQuantity\":\"0\"}");

    // when
    Trading result = trading();

    // then
    assertThat(result.tradeCount()).isZero();
  }

  @Test
  void 본문이_없으면_500_COMMON_999다() {
    // given
    BROKER.reply(ISSUANCE_PATH, 200, "application/json", "");

    // when
    Throwable thrown = catchThrowable(this::issuance);

    // then
    assertErrorCode(thrown, CommonErrorCode.INTERNAL_ERROR);
  }

  @Test
  void JSON으로_읽을_수_없으면_500_COMMON_999이고_원인_예외를_담는다(CapturedOutput output) {
    // given
    BROKER.reply(ISSUANCE_PATH, 200, "application/json", "{\"issuanceStatus\":");

    // when
    Throwable thrown = catchThrowable(this::issuance);

    // then
    assertErrorCode(thrown, CommonErrorCode.INTERNAL_ERROR);
    assertThat(thrown.getCause()).isNotNull();
    assertThat(output).contains("ERROR").contains(ISSUANCE_PATH).doesNotContain(TOKEN);
  }

  @Test
  void JSON이_아닌_형식이면_500_COMMON_999다() {
    // given
    BROKER.reply(ISSUANCE_PATH, 200, "text/html", "<html>gateway</html>");

    // when
    Throwable thrown = catchThrowable(this::issuance);

    // then
    assertErrorCode(thrown, CommonErrorCode.INTERNAL_ERROR);
  }

  @Test
  void 필수_필드가_없으면_500_COMMON_999다(CapturedOutput output) {
    // given
    BROKER.json(ISSUANCE_PATH, "{\"issuanceStatus\":\"COMPLETED\"}");

    // when
    Throwable thrown = catchThrowable(this::issuance);

    // then
    assertErrorCode(thrown, CommonErrorCode.INTERNAL_ERROR);
    assertThat(output).contains("ERROR").contains(ISSUANCE_PATH).doesNotContain(TOKEN);
  }

  @Test
  void 프로젝트_확인_응답에_projectId가_없으면_500_COMMON_999다() {
    // given
    BROKER.json(PROJECT_PATH, "{}");

    // when
    Throwable thrown = catchThrowable(() -> client().project("securities", SECURITY));

    // then
    assertErrorCode(thrown, CommonErrorCode.INTERNAL_ERROR);
  }

  @Test
  void 목록_항목의_필수_필드가_없어도_500_COMMON_999다() {
    // given
    String path = "/api/v1/internal/issuer/securities/" + SECURITY + "/rights-events";
    BROKER.json(
        path,
        "{\"items\":[{\"eventType\":\"ISSUE\",\"recordedAt\":\"2026-12-01T00:00:00Z\"}],"
            + "\"page\":0,\"size\":20,\"totalCount\":1}");

    // when
    Throwable thrown =
        catchThrowable(() ->
            client()
                .report("securities", SECURITY, "rights-events", PROJECT, Map.of(), Events.class));

    // then
    assertErrorCode(thrown, CommonErrorCode.INTERNAL_ERROR);
  }

  @ParameterizedTest
  @ValueSource(strings = {"", "short-token", "0123456789012345678901234567890"})
  void 서비스_토큰이_없거나_32자_미만이면_Broker를_부르지_않고_500_COMMON_999다(String token, CapturedOutput output) {
    // given
    BrokerIssuerReportClient client =
        new BrokerIssuerReportClient(
            properties(BROKER.url(), token, Duration.ofSeconds(5)), VALIDATOR);

    // when
    Throwable thrown = catchThrowable(() -> client.project("securities", SECURITY));

    // then
    assertErrorCode(thrown, CommonErrorCode.INTERNAL_ERROR);
    assertThat(BROKER.requests()).isEmpty();
    assertThat(output).contains("ERROR");
    if (!token.isEmpty()) {
      assertThat(output).doesNotContain(token);
    }
  }

  // 32자 이상이어도 헤더에 쓸 수 없는 문자가 있으면 HTTP 클라이언트가 값을 담은 예외를 던질 수 있어 호출 전에 거른다.
  @ParameterizedTest
  @ValueSource(
      strings = {
        "token with spaces 0123456789abcdefghij",
        "token\u0001control-0123456789abcdefghij",
        "token\r\nX-Injected: 0123456789abcdefgh",
        "토큰-비ASCII-0123456789abcdefghijklmnopqr",
        "\ttab-leading-0123456789abcdefghijklmn"
      })
  void 서비스_토큰에_헤더에_쓸_수_없는_문자가_있으면_Broker를_부르지_않고_500_COMMON_999다(
      String token, CapturedOutput output) {
    // given
    BrokerIssuerReportClient client =
        new BrokerIssuerReportClient(
            properties(BROKER.url(), token, Duration.ofSeconds(5)), VALIDATOR);

    // when
    Throwable thrown = catchThrowable(() -> client.project("securities", SECURITY));

    // then
    assertThat(token.length()).isGreaterThanOrEqualTo(32);
    assertErrorCode(thrown, CommonErrorCode.INTERNAL_ERROR);
    assertThat(BROKER.requests()).isEmpty();
    assertThat(output).contains("ERROR").doesNotContain(token);
    for (Throwable t = thrown; t != null; t = t.getCause()) {
      assertThat(t.toString()).doesNotContain(token);
    }
  }

  @Test
  void 설정의_toString에_토큰이_나오지_않는다() {
    // given
    BrokerClientProperties properties = properties(BROKER.url(), TOKEN, Duration.ofSeconds(5));

    // when
    String text = properties.toString();

    // then
    assertThat(text).doesNotContain(TOKEN).contains("****");
  }

  private Rights rights() {
    return client().report("securities", SECURITY, "overview", PROJECT, Map.of(), Rights.class);
  }

  private Events events() {
    return client()
        .report("securities", SECURITY, "rights-events", PROJECT, Map.of(), Events.class);
  }

  private Trading trading() {
    return client()
        .report("securities", SECURITY, "trading-summary", PROJECT, Map.of(), Trading.class);
  }

  private Issuance issuance() {
    return client()
        .report("securities", SECURITY, "issuance-results", PROJECT, Map.of(), Issuance.class);
  }

  @Test
  void 요청_처리_중이면_가짜_Broker가_같은_X_Request_Id를_받는다() {
    // given
    BROKER.json(ISSUANCE_PATH, ISSUANCE_JSON);
    MDC.put(LogFields.REQUEST_ID, "req-propagated-1");

    // when
    try {
      client()
          .report("securities", SECURITY, "issuance-results", PROJECT, Map.of(), Issuance.class);
    } finally {
      MDC.remove(LogFields.REQUEST_ID);
    }

    // then
    assertThat(BROKER.requests().getFirst().requestId()).isEqualTo("req-propagated-1");
  }

  @Test
  void 요청_밖에서_부르면_X_Request_Id를_싣지_않는다() {
    // given
    BROKER.json(ISSUANCE_PATH, ISSUANCE_JSON);

    // when
    client().report("securities", SECURITY, "issuance-results", PROJECT, Map.of(), Issuance.class);

    // then
    assertThat(BROKER.requests().getFirst().requestId()).isNull();
  }

  private static BrokerIssuerReportClient client() {
    return new BrokerIssuerReportClient(
        properties(BROKER.url(), TOKEN, Duration.ofSeconds(5)), VALIDATOR);
  }

  private static BrokerClientProperties properties(String url, String token, Duration read) {
    return new BrokerClientProperties(url, token, Duration.ofSeconds(3), read);
  }

  private static void assertErrorCode(Throwable thrown, CommonErrorCode expected) {
    assertThat(thrown)
        .isInstanceOfSatisfying(
            BusinessException.class, e -> assertThat(e.getErrorCode()).isEqualTo(expected));
  }
}
