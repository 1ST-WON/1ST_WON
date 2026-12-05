package com.woncoin.common.integration;

import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionSynchronizationManager;

// 받은 편지를 업무 반영과 같은 트랜잭션에서 먼저 기록한다. 반영이 실패하면 기록도 롤백돼 다시 받을 수 있다.
// 같은 편지가 동시에 오면 뒤의 INSERT가 앞 트랜잭션이 끝날 때까지 기다렸다가 0행이 된다.
public class InboxRecorder {

  private static final Pattern SCHEMA = Pattern.compile("[a-z][a-z0-9_]{0,62}");

  private final JdbcClient jdbc;
  private final String insertSql;

  public InboxRecorder(String schema, JdbcClient jdbc) {
    if (schema == null || !SCHEMA.matcher(schema).matches()) {
      throw new IllegalArgumentException("schema must be a lowercase SQL identifier");
    }
    this.jdbc = jdbc;
    this.insertSql =
        "INSERT INTO \""
            + schema
            + "\".integration_inboxes (source_service, event_id) VALUES (:source, :eventId)"
            + " ON CONFLICT (source_service, event_id) DO NOTHING";
  }

  // 처음 받은 편지면 true, 이미 처리한 편지면 false다.
  public boolean recordFirst(String sourceService, UUID eventId) {
    if (!TransactionSynchronizationManager.isActualTransactionActive()) {
      throw new IllegalStateException("inbox must be written inside the business transaction");
    }
    return jdbc.sql(insertSql).param("source", sourceService).param("eventId", eventId).update()
        == 1;
  }
}
