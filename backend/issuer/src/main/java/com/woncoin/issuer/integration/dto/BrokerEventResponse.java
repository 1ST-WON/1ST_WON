package com.woncoin.issuer.integration.dto;

public record BrokerEventResponse(String eventId, Outcome outcome) {

  // DUPLICATE는 이미 처리한 편지, IGNORED는 받았지만 지금 상태에 맞지 않아 반영하지 않은 편지다. 둘 다 Broker는 다시 보내지 않는다.
  public enum Outcome {
    APPLIED,
    IGNORED,
    DUPLICATE
  }
}
