package com.woncoin.issuer.issuance.dto;

import java.util.UUID;

public record ContractRejectionResponse(UUID contractId, long version, String status) {}
