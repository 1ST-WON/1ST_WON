package com.woncoin.issuer.performance.repository;

import java.sql.Date;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

// 보고서 ID는 Issuer가 만들어 Broker에 보내는 값이라 DB 기본값이 아니라 받은 ID로 넣는다.
@Repository
@RequiredArgsConstructor
public class PerformanceReportRepository {

  private final JdbcClient jdbc;

  public void insert(
      UUID reportId,
      UUID projectId,
      LocalDate periodStart,
      LocalDate periodEnd,
      String summary,
      Instant submittedAt,
      List<UUID> documentIds) {
    jdbc.sql(
            "INSERT INTO issuer.performance_reports"
                + " (id, project_id, period_start, period_end, summary, submitted_at)"
                + " VALUES (?, ?, ?, ?, ?, ?)")
        .params(
            reportId,
            projectId,
            Date.valueOf(periodStart),
            Date.valueOf(periodEnd),
            summary,
            OffsetDateTime.ofInstant(submittedAt, ZoneOffset.UTC))
        .update();
    for (UUID documentId : documentIds) {
      jdbc.sql("INSERT INTO issuer.report_documents (report_id, document_id) VALUES (?, ?)")
          .params(reportId, documentId)
          .update();
    }
  }
}
