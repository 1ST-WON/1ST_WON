package com.woncoin.common.integration;

import java.time.Instant;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

// 서비스 사이 우편함 메시지의 봉투다. eventId는 보낸 쪽 outbox 행의 ID라서 받는 쪽은 (보낸 서비스, eventId)로 중복을 거른다.
public record IntegrationEvent(
    UUID eventId, String eventType, String aggregateId, Instant occurredAt, JsonNode payload) {}
