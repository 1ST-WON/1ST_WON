package com.woncoin.issuer.global.idempotency;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.idempotency.IdempotencyService;
import com.woncoin.issuer.global.support.IntegrationTestSupport;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

class IdempotencyServiceIntegrationTest extends IntegrationTestSupport {

  private static final Map<String, String> REQUEST = Map.of("name", "원코인");

  @Autowired private IdempotencyService idempotencyService;
  @Autowired private TransactionTemplate transactionTemplate;
  @Autowired private ObjectMapper objectMapper;
  @Autowired private JdbcTemplate issuerJdbc;

  @Test
  void 트랜잭션_밖에서_부르면_실패하고_기록을_남기지_않는다() {
    // given
    String key = "key-1";

    // when
    Throwable thrown = catchThrowable(() -> execute(key, REQUEST, () -> "created"));

    // then
    assertThat(thrown).isInstanceOf(IllegalTransactionStateException.class);
    assertThat(recordCount()).isZero();
  }

  @Test
  void 같은_키의_기록에_저장된_응답이_없으면_COMMON_999다() throws Exception {
    // given
    String hash =
        HexFormat.of()
            .formatHex(
                MessageDigest.getInstance("SHA-256")
                    .digest(objectMapper.writeValueAsBytes(REQUEST)));
    ADMIN_JDBC.update(
        "INSERT INTO issuer.idempotency_records (actor_id, route, key, request_hash)"
            + " VALUES ('1', '/test', 'key-1', ?)",
        hash);

    // when
    Throwable thrown = catchThrowable(() -> inTransaction("key-1", REQUEST, () -> "created"));

    // then
    assertThat(thrown)
        .isInstanceOfSatisfying(
            BusinessException.class,
            e -> assertThat(e.getErrorCode()).isEqualTo(CommonErrorCode.INTERNAL_ERROR));
  }

  @Test
  void Map_키_순서만_다른_요청은_같은_요청으로_보고_첫_결과를_돌려준다() {
    // given
    Map<String, String> first = new LinkedHashMap<>();
    first.put("a", "1");
    first.put("b", "2");
    Map<String, String> reordered = new LinkedHashMap<>();
    reordered.put("b", "2");
    reordered.put("a", "1");
    inTransaction("key-1", first, () -> "first");

    // when
    String result = inTransaction("key-1", reordered, () -> "second");

    // then
    assertThat(result).isEqualTo("first");
    assertThat(recordCount()).isEqualTo(1);
  }

  @Test
  void 같은_키의_첫_요청이_커밋되면_기다리던_두_번째_요청은_첫_응답을_돌려받는다() throws Exception {
    // given
    CountDownLatch held = new CountDownLatch(1);
    CountDownLatch release = new CountDownLatch(1);
    AtomicInteger secondCalls = new AtomicInteger();

    // when
    Future<String> first = submit(() -> inTransaction("key-1", REQUEST, holdThen(held, release)));
    boolean heldInTime = held.await(10, TimeUnit.SECONDS);
    Future<String> second =
        submit(() -> inTransaction("key-1", REQUEST, countingInsert(secondCalls)));
    boolean secondWaited = awaitLockWaiters(1);
    release.countDown();

    // then
    assertThat(heldInTime).isTrue();
    assertThat(secondWaited).isTrue();
    String firstId = first.get(30, TimeUnit.SECONDS);
    assertThat(second.get(30, TimeUnit.SECONDS)).isEqualTo(firstId);
    assertThat(secondCalls).hasValue(0);
    assertThat(companyCount()).isEqualTo(1);
    assertThat(recordCount()).isEqualTo(1);
  }

  @Test
  void 같은_키의_첫_요청이_롤백되면_기다리던_두_번째_요청이_키를_얻어_새로_처리한다() throws Exception {
    // given
    CountDownLatch held = new CountDownLatch(1);
    CountDownLatch release = new CountDownLatch(1);
    AtomicInteger secondCalls = new AtomicInteger();
    Supplier<String> holdThenFail =
        () -> {
          holdThen(held, release).get();
          throw new IllegalStateException("rollback first");
        };

    // when
    Future<String> first = submit(() -> inTransaction("key-1", REQUEST, holdThenFail));
    boolean heldInTime = held.await(10, TimeUnit.SECONDS);
    Future<String> second =
        submit(() -> inTransaction("key-1", REQUEST, countingInsert(secondCalls)));
    boolean secondWaited = awaitLockWaiters(1);
    release.countDown();

    // then
    assertThat(heldInTime).isTrue();
    assertThat(secondWaited).isTrue();
    assertThat(catchThrowable(() -> first.get(30, TimeUnit.SECONDS)))
        .isInstanceOf(ExecutionException.class)
        .hasRootCauseMessage("rollback first");
    assertThat(second.get(30, TimeUnit.SECONDS)).isNotNull();
    assertThat(secondCalls).hasValue(1);
    assertThat(companyCount()).isEqualTo(1);
    assertThat(recordCount()).isEqualTo(1);
  }

  private Supplier<String> holdThen(CountDownLatch held, CountDownLatch release) {
    return () -> {
      String id = insertCompany();
      held.countDown();
      try {
        release.await(10, TimeUnit.SECONDS);
      } catch (InterruptedException e) {
        Thread.currentThread().interrupt();
        throw new IllegalStateException(e);
      }
      return id;
    };
  }

  private Supplier<String> countingInsert(AtomicInteger calls) {
    return () -> {
      calls.incrementAndGet();
      return insertCompany();
    };
  }

  private String insertCompany() {
    return issuerJdbc.queryForObject(
        "INSERT INTO issuer.companies (business_number, name) VALUES ('1234567890', '원코인')"
            + " RETURNING id::text",
        String.class);
  }

  private <T> Future<T> submit(Callable<T> task) {
    ExecutorService executor = Executors.newSingleThreadExecutor();
    try {
      return executor.submit(task);
    } finally {
      executor.shutdown();
    }
  }

  private String inTransaction(String key, Object request, Supplier<String> callback) {
    return transactionTemplate.execute(status -> execute(key, request, callback));
  }

  private String execute(String key, Object request, Supplier<String> callback) {
    return idempotencyService.execute(
        "1", "/test", key, request, HttpStatus.CREATED, String.class, callback);
  }

  private int recordCount() {
    return ADMIN_JDBC.queryForObject(
        "SELECT count(*) FROM issuer.idempotency_records", Integer.class);
  }

  private int companyCount() {
    return ADMIN_JDBC.queryForObject("SELECT count(*) FROM issuer.companies", Integer.class);
  }
}
