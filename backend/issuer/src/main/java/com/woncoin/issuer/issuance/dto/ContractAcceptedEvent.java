package com.woncoin.issuer.issuance.dto;

import java.time.Instant;

// acceptedBy는 동의한 Issuer 사용자 ID다. Broker investment_contracts.accepted_by(bigint)에 그대로 넣는다.
public record ContractAcceptedEvent(
    String contractId, String projectId, long version, String acceptedBy, Instant acceptedAt) {}
