package com.woncoin.broker.company.repository;

import com.woncoin.broker.company.dto.CompanyReviews.DecisionEvent;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class CompanyDecisionRepository {
  private final JdbcClient jdbc;

  public boolean recordRegistration(UUID company, Instant requestedAt) {
    return jdbc.sql(
                """
                INSERT INTO broker.company_registration_requests (company_id, requested_at)
                VALUES (:company, :at)
                ON CONFLICT (company_id) DO UPDATE SET requested_at = EXCLUDED.requested_at
                WHERE company_registration_requests.requested_at < EXCLUDED.requested_at
                """)
            .param("company", company)
            .param("at", Timestamp.from(requestedAt))
            .update()
        == 1;
  }

  public Optional<Instant> lockRegistrationRequest(UUID company) {
    return jdbc.sql(
            """
            SELECT requested_at FROM broker.company_registration_requests
            WHERE company_id = :company FOR SHARE
            """)
        .param("company", company)
        .query((row, index) -> row.getTimestamp(1).toInstant())
        .optional();
  }

  public boolean insert(String actor, DecisionEvent event) {
    return jdbc.sql(
                """
                INSERT INTO broker.company_registration_decisions
                  (company_id, requested_at, decision, reason, decided_at, decided_by)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT (company_id, requested_at) DO NOTHING
                """)
            .params(
                event.companyId(),
                Timestamp.from(event.requestedAt()),
                event.decision().name(),
                event.reason(),
                Timestamp.from(event.decidedAt()),
                Long.parseLong(actor))
            .update()
        == 1;
  }
}
