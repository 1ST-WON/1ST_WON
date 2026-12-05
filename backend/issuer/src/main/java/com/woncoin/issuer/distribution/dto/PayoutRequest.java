package com.woncoin.issuer.distribution.dto;

import com.woncoin.issuer.global.json.StrictLongDeserializer;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import tools.jackson.databind.annotation.JsonDeserialize;

public record PayoutRequest(
    @NotNull @PositiveOrZero @JsonDeserialize(using = StrictLongDeserializer.class)
        Long expectedVersion) {}
