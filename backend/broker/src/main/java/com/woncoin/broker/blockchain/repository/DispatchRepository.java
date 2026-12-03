package com.woncoin.broker.blockchain.repository;

import com.woncoin.broker.blockchain.dto.DispatchRequest;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class DispatchRepository {
  private final JdbcClient jdbc;

  public UUID insertOperation(DispatchRequest request, String payload) {
    return jdbc.sql(
            """
            INSERT INTO broker.chain_operations
              (security_id, operation_type, business_id, work_key, payload_hash, phase, chain_id)
            VALUES (?, ?, ?, ?, '0x' || encode(sha256(convert_to(?, 'UTF8')), 'hex'), ?, 11155111)
            ON CONFLICT DO NOTHING RETURNING id
            """)
        .params(
            request.securityId(),
            request.operationType(),
            request.businessId(),
            request.workKey(),
            payload,
            request.calls().getFirst().phase().name())
        .query(UUID.class)
        .optional()
        .orElse(null);
  }

  public Optional<UUID> findMatching(DispatchRequest request, String payload) {
    return jdbc.sql(
            """
            SELECT id FROM broker.chain_operations WHERE operation_type = ? AND business_id = ?
              AND work_key = ? AND payload_hash = '0x' || encode(sha256(convert_to(?, 'UTF8')), 'hex')
            """)
        .params(request.operationType(), request.businessId(), request.workKey(), payload)
        .query(UUID.class)
        .optional();
  }

  public void addStep(UUID id, int sequence, String phase) {
    jdbc.sql(
            "INSERT INTO broker.chain_operation_steps (operation_id, sequence, step_type) VALUES (?, ?, ?)")
        .params(id, sequence, phase)
        .update();
  }

  public void enqueue(UUID id, String payload) {
    jdbc.sql(
            """
            INSERT INTO broker.integration_outboxes (event_type, aggregate_id, payload)
            VALUES ('CHAIN_DISPATCH', ?, CAST(? AS jsonb))
            """)
        .params(id.toString(), payload)
        .update();
  }
}
