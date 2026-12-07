package com.woncoin.broker.securities.repository;

import com.woncoin.broker.securities.dto.Securities.Create;
import com.woncoin.broker.securities.dto.Securities.Created;
import com.woncoin.broker.securities.dto.Securities.Detail;
import com.woncoin.broker.securities.dto.Securities.Filter;
import com.woncoin.broker.securities.dto.Securities.LifecycleStatus;
import com.woncoin.broker.securities.dto.Securities.Page;
import com.woncoin.broker.securities.dto.Securities.TradingStatus;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class SecurityRepository {

  private static final String SELECT_COLUMNS =
      """
      SELECT s.*,c.id AS closeout_id,c.status AS closeout_status,
             ledger.issued, ledger.extinguished, positions.active, positions.holders
      FROM broker.securities s
      LEFT JOIN broker.closeouts c ON c.security_id=s.id
      LEFT JOIN LATERAL (
        SELECT SUM(e.signed_quantity) FILTER (WHERE e.entry_type='ISSUE')::text AS issued,
               (-SUM(e.signed_quantity) FILTER (WHERE e.entry_type='BURN'))::text AS extinguished
        FROM broker.rights_ledger_entries e WHERE e.security_id=s.id
      ) ledger ON true
      LEFT JOIN LATERAL (
        SELECT SUM(p.confirmed_quantity)::text AS active,
               COUNT(*) FILTER (WHERE p.confirmed_quantity>0) AS holders
        FROM broker.positions p WHERE p.security_id=s.id
      ) positions ON true
      """;

  private final JdbcClient jdbc;

  public Optional<String> lockOfferingStatus(UUID offeringId) {
    return jdbc.sql("SELECT status FROM broker.offerings WHERE id = :id FOR UPDATE")
        .param("id", offeringId)
        .query(String.class)
        .optional();
  }

  public Optional<Created> create(Create request, int feeRateBps) {
    return jdbc.sql(
            """
            INSERT INTO broker.securities (offering_id, security_code, name, fee_rate_bps)
            VALUES (:offeringId, :securityCode, :name, :feeRateBps)
            ON CONFLICT DO NOTHING
            RETURNING id, lifecycle_status, version
            """)
        .param("offeringId", request.offeringId())
        .param("securityCode", request.securityCode())
        .param("name", request.name())
        .param("feeRateBps", feeRateBps)
        .query((row, index) ->
            new Created(
                row.getObject("id", UUID.class),
                LifecycleStatus.valueOf(row.getString("lifecycle_status")),
                row.getLong("version")))
        .optional();
  }

  public Page findPage(Filter filter) {
    String where =
        """
        WHERE (CAST(:status AS text) IS NULL OR s.lifecycle_status=:status)
          AND (CAST(:trading AS text) IS NULL OR s.trading_status=:trading)
          AND (CAST(:code AS text) IS NULL OR strpos(lower(s.security_code),lower(:code))>0)
          AND (CAST(:name AS text) IS NULL OR strpos(lower(s.name),lower(:name))>0)
          AND (CAST(:from AS timestamptz) IS NULL OR s.trading_opened_at>=:from)
          AND (CAST(:until AS timestamptz) IS NULL OR s.trading_opened_at<:until)
        """;
    long count =
        filtered("SELECT count(*) FROM broker.securities s " + where, filter)
            .query(Long.class)
            .single();
    var items =
        filtered(
                SELECT_COLUMNS + where + " ORDER BY security_code LIMIT :size OFFSET :offset",
                filter)
            .param("size", filter.size())
            .param("offset", (long) filter.page() * filter.size())
            .query((row, index) -> detail(row))
            .list();
    return new Page(List.copyOf(items), filter.page(), filter.size(), count);
  }

  private JdbcClient.StatementSpec filtered(String sql, Filter filter) {
    return jdbc.sql(sql)
        .param(
            "status",
            filter.lifecycleStatus() == null ? null : filter.lifecycleStatus().name(),
            Types.VARCHAR)
        .param(
            "trading",
            filter.tradingStatus() == null ? null : filter.tradingStatus().name(),
            Types.VARCHAR)
        .param("code", filter.securityCode(), Types.VARCHAR)
        .param("name", filter.name(), Types.VARCHAR)
        .param("from", timestamp(filter.from()), Types.TIMESTAMP_WITH_TIMEZONE)
        .param("until", timestamp(filter.until()), Types.TIMESTAMP_WITH_TIMEZONE);
  }

  private OffsetDateTime timestamp(Instant value) {
    return value == null ? null : value.atOffset(ZoneOffset.UTC);
  }

  public Optional<Detail> findById(UUID id) {
    return jdbc.sql(SELECT_COLUMNS + " WHERE s.id = :id")
        .param("id", id)
        .query((row, index) -> detail(row))
        .optional();
  }

  private Detail detail(ResultSet row) throws SQLException {
    var opened = row.getObject("trading_opened_at", OffsetDateTime.class);
    return new Detail(
        row.getObject("id", UUID.class),
        row.getString("security_code"),
        row.getString("name"),
        LifecycleStatus.valueOf(row.getString("lifecycle_status")),
        TradingStatus.valueOf(row.getString("trading_status")),
        row.getLong("version"),
        opened == null ? null : opened.toInstant(),
        row.getObject("closeout_id", UUID.class),
        row.getString("closeout_status"),
        row.getString("issued"),
        row.getString("active"),
        row.getString("extinguished"),
        row.getLong("holders"));
  }
}
