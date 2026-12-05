package com.woncoin.issuer.distribution.repository;

import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class PayoutRequestRepository {

  private final JdbcClient jdbc;

  // 같은 회차·버전이 이미 있으면 0행이라 false다. 진행 중인 같은 값의 INSERT가 있으면 그 트랜잭션이 끝날 때까지 기다린다.
  public boolean insertFirst(
      UUID payoutRequestId, UUID roundId, long expectedVersion, UUID projectId) {
    return jdbc.sql(
                "INSERT INTO issuer.payout_requests"
                    + " (payout_request_id, round_id, expected_version, project_id)"
                    + " VALUES (?, ?, ?, ?) ON CONFLICT (round_id, expected_version) DO NOTHING")
            .params(payoutRequestId, roundId, expectedVersion, projectId)
            .update()
        == 1;
  }
}
