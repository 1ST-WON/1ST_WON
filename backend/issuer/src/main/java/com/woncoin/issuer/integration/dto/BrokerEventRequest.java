package com.woncoin.issuer.integration.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

// payload는 eventType마다 모양이 달라 서비스에서 종류를 확인한 뒤 해당 DTO로 바꿔 검사한다.
public record BrokerEventRequest(
    @NotNull UUID eventId,
    @NotBlank String eventType,
    @NotBlank String aggregateId,
    @NotNull Instant occurredAt,
    @NotNull JsonNode payload) {}
