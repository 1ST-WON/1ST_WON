package com.woncoin.issuer.global.client;

// BusinessException의 원인으로 남기는 예외다. Broker 응답 원문이나 하위 라이브러리 예외 메시지(본문 조각·헤더 값이 들어갈 수 있다)를
// 담지 않고, 경로와 상태 코드·원인 예외의 클래스 이름만 담는다.
public final class BrokerCallFailure extends RuntimeException {

  BrokerCallFailure(String path, String reason) {
    super("path=" + path + ", " + reason, null, false, true);
  }
}
