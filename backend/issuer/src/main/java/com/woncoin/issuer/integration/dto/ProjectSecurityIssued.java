package com.woncoin.issuer.integration.dto;

import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.util.UUID;

public record ProjectSecurityIssued(
    @NotNull UUID projectId, @NotNull UUID securityId, @NotNull Instant issuedAt) {}
