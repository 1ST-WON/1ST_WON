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
      "SELECT id, security_code, name, lifecycle_status, trading_status, version FROM broker.securities";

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
    String status = filter.lifecycleStatus() == null ? null : filter.lifecycleStatus().name();
    String where = " WHERE (CAST(:status AS TEXT) IS NULL OR lifecycle_status = :status)";
    long count =
        jdbc.sql("SELECT count(*) FROM broker.securities" + where)
            .param("status", status, Types.VARCHAR)
            .query(Long.class)
            .single();
    var items =
        jdbc.sql(SELECT_COLUMNS + where + " ORDER BY security_code LIMIT :size OFFSET :offset")
            .param("status", status, Types.VARCHAR)
            .param("size", filter.size())
            .param("offset", (long) filter.page() * filter.size())
            .query((row, index) -> detail(row))
            .list();
    return new Page(List.copyOf(items), filter.page(), filter.size(), count);
  }

  public Optional<Detail> findById(UUID id) {
    return jdbc.sql(SELECT_COLUMNS + " WHERE id = :id")
        .param("id", id)
        .query((row, index) -> detail(row))
        .optional();
  }

  private Detail detail(ResultSet row) throws SQLException {
    return new Detail(
        row.getObject("id", UUID.class),
        row.getString("security_code"),
        row.getString("name"),
        LifecycleStatus.valueOf(row.getString("lifecycle_status")),
        TradingStatus.valueOf(row.getString("trading_status")),
        row.getLong("version"));
  }
}
