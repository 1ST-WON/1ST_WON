package com.woncoin.common.integration;

import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.ObjectMapper;

// 업무 저장과 같은 트랜잭션에서만 편지를 넣는다. 트랜잭션 밖에서 넣으면 업무가 롤백돼도 편지가 남는다.
// @Transactional은 service 패키지에만 두는 규칙이라 MANDATORY 대신 트랜잭션 참여 여부를 직접 확인한다.
// created_at은 트랜잭션 시작 시각(now())이 아니라 넣는 순간의 시각이다. 같은 aggregate 행 잠금을 기다린 트랜잭션의 편지가
// 앞 트랜잭션의 편지보다 이른 시각을 갖지 않게 해 전달 순서를 커밋 순서와 맞춘다.
public class OutboxWriter {

  private static final Pattern SCHEMA = Pattern.compile("[a-z][a-z0-9_]{0,62}");

  private final JdbcClient jdbc;
  private final ObjectMapper mapper;
  private final String insertSql;

  public OutboxWriter(String schema, JdbcClient jdbc, ObjectMapper mapper) {
    if (schema == null || !SCHEMA.matcher(schema).matches()) {
      throw new IllegalArgumentException("schema must be a lowercase SQL identifier");
    }
    this.jdbc = jdbc;
    this.mapper = mapper;
    this.insertSql =
        "INSERT INTO \""
            + schema
            + "\".integration_outboxes (event_type, aggregate_id, payload, created_at)"
            + " VALUES (:eventType, :aggregateId, CAST(:payload AS JSONB), clock_timestamp())"
            + " RETURNING id";
  }

  public UUID append(String eventType, String aggregateId, Object payload) {
    if (!TransactionSynchronizationManager.isActualTransactionActive()) {
      throw new IllegalStateException("outbox must be written inside the business transaction");
    }
    return jdbc.sql(insertSql)
        .param("eventType", eventType)
        .param("aggregateId", aggregateId)
        .param("payload", mapper.writeValueAsString(payload))
        .query(UUID.class)
        .single();
  }
}
