package com.woncoin.issuer.distribution.dto;

// Broker는 payoutRequestId를 지급 요청 ID로 그대로 쓰고, requestedBy(발행 기업 ID)를 요청자로 기록한다.
public record PayoutRequestedEvent(
    String payoutRequestId,
    String roundId,
    String projectId,
    long expectedVersion,
    String requestedBy) {}
