package com.woncoin.issuer.issuance.dto;

// Broker는 applicationId를 자기 발행 신청 ID로 그대로 저장한다.
public record IssuanceApplicationEvent(
    String applicationId,
    String reviewId,
    String projectId,
    String companyId,
    String desiredQuantity,
    String desiredUnitPrice) {}
