package com.woncoin.issuer.issuance.dto;

import java.time.Instant;

// rejectedBy는 거절한 Issuer 사용자 ID다. reason은 기업이 쓴 내용 그대로이고 없으면 null이다.
public record ContractRejectedEvent(
    String contractId,
    String projectId,
    long version,
    String rejectedBy,
    Instant rejectedAt,
    String reason) {}
