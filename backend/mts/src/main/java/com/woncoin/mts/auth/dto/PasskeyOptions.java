package com.woncoin.mts.auth.dto;

import java.util.UUID;
import tools.jackson.databind.JsonNode;

public record PasskeyOptions(UUID requestId, JsonNode publicKey) {}
