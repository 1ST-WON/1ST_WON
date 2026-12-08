package com.woncoin.mts.auth.dto;

import jakarta.validation.constraints.NotNull;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

public record PasskeyRequest(@NotNull UUID requestId, @NotNull JsonNode credential) {}
