package com.woncoin.common.integration;

public record DeliveryResult(Outcome outcome, String errorCode) {

  public enum Outcome {
    DELIVERED,
    RETRY,
    REJECTED
  }

  public static DeliveryResult delivered() {
    return new DeliveryResult(Outcome.DELIVERED, null);
  }

  // 일시 장애라 다음 시도 시각에 다시 보낸다.
  public static DeliveryResult retry(String errorCode) {
    return new DeliveryResult(Outcome.RETRY, errorCode);
  }

  // 다시 보내도 결과가 같아 바로 FAILED로 보관한다.
  public static DeliveryResult rejected(String errorCode) {
    return new DeliveryResult(Outcome.REJECTED, errorCode);
  }
}
