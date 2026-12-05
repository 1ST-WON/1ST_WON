package com.woncoin.issuer.integration.dto;

import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.util.UUID;

public record ProjectOfferingLinked(
    @NotNull UUID projectId, @NotNull UUID offeringId, @NotNull Instant linkedAt) {}
