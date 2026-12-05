package com.woncoin.issuer.issuance.dto;

import com.woncoin.issuer.global.json.StrictLongDeserializer;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import tools.jackson.databind.annotation.JsonDeserialize;

public record ContractAcceptanceRequest(
    @NotNull @PositiveOrZero @JsonDeserialize(using = StrictLongDeserializer.class) Long version) {}
