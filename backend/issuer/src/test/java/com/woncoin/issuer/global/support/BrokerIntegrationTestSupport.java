package com.woncoin.issuer.global.support;

import com.woncoin.issuer.global.client.FakeBroker;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

// Broker를 부르는 통합 테스트가 같은 가짜 Broker와 같은 설정을 써야 스프링 컨텍스트 하나를 함께 쓴다.
// 컨텍스트마다 DB 연결 풀이 생겨 늘어나면 테스트 DB의 연결 수 한도를 넘는다.
public abstract class BrokerIntegrationTestSupport extends IntegrationTestSupport {

  protected static final String SERVICE_TOKEN = "test-only-issuer-broker-token-0123456789";
  protected static final FakeBroker BROKER = FakeBroker.start();

  static {
    Runtime.getRuntime().addShutdownHook(new Thread(BROKER::close));
  }

  // application.yml이 읽는 환경 변수 이름으로 넣어 기본값(연결 3초·읽기 5초)이 아니라 이 값이 실제 호출에 쓰이는지 본다.
  @DynamicPropertySource
  static void broker(DynamicPropertyRegistry registry) {
    registry.add("BROKER_API_URL", BROKER::url);
    registry.add("ISSUER_BROKER_SERVICE_TOKEN", () -> SERVICE_TOKEN);
    registry.add("ISSUER_BROKER_CONNECT_TIMEOUT", () -> "1500ms");
    registry.add("ISSUER_BROKER_READ_TIMEOUT", () -> "300ms");
    // 지연 응답 두 통이면 넘는 상한이다. 잠금 시간 검사(상한 + 연결 + 읽기 + 여유 < 잠금 최대 시간)는 기본값으로 통과한다.
    registry.add("ISSUER_OUTBOX_RELAY_BATCH_TIME_LIMIT", () -> "300ms");
    // 테스트 연결 초기화의 lock_timeout(5초)보다 짧아야 전달기 자체의 DB 대기 상한이 걸리는지 구분된다.
    registry.add("ISSUER_OUTBOX_RELAY_DB_TIMEOUT", () -> "1s");
  }

  @BeforeEach
  void resetBroker() {
    BROKER.reset();
  }
}
