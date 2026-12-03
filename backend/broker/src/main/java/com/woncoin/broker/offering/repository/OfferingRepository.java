package com.woncoin.broker.offering.repository;

import com.woncoin.broker.offering.dto.OfferingRequests.Create;
import com.woncoin.broker.offering.dto.OfferingRequests.SubscriptionFilter;
import com.woncoin.broker.offering.dto.OfferingRequests.SubscriptionStatus;
import com.woncoin.broker.offering.dto.OfferingResponses.Created;
import com.woncoin.broker.offering.dto.OfferingResponses.Published;
import com.woncoin.broker.offering.dto.OfferingResponses.Subscription;
import com.woncoin.broker.offering.dto.OfferingResponses.Subscriptions;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.sql.Types;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
@RequiredArgsConstructor
public class OfferingRepository {

  private final JdbcClient jdbc;

  public Optional<String> lockApplication(UUID id) {
    return jdbc.sql("SELECT status FROM broker.issuance_applications WHERE id = :id FOR UPDATE")
        .param("id", id)
        .query(String.class)
        .optional();
  }

  public boolean hasAcceptedContract(UUID applicationId) {
    return jdbc.sql(
            """
            SELECT COALESCE((
              SELECT status = 'ACCEPTED' FROM broker.investment_contracts
              WHERE application_id = :id ORDER BY version DESC LIMIT 1
            ), FALSE)
            """)
        .param("id", applicationId)
        .query(Boolean.class)
        .single();
  }

  public boolean hasActiveOffering(UUID applicationId) {
    return jdbc.sql(
            """
            SELECT EXISTS (SELECT 1 FROM broker.offerings
                           WHERE application_id = :id AND status <> 'CANCELLED')
            """)
        .param("id", applicationId)
        .query(Boolean.class)
        .single();
  }

  public Created create(Create request, BigInteger quantity, BigInteger limit) {
    return jdbc.sql(
            """
            INSERT INTO broker.offerings
              (application_id, title, target_quantity, unit_price, subscription_limit,
               margin_rate_bps, opens_at, closes_at, disclosure_version)
            VALUES (:applicationId, :title, :quantity, :unitPrice, :limit,
                    :margin, :opensAt, :closesAt, 0)
            RETURNING id, status, version
            """)
        .param("applicationId", request.applicationId())
        .param("title", request.title())
        .param("quantity", new BigDecimal(quantity))
        .param("unitPrice", new BigDecimal(request.unitPrice()))
        .param("limit", new BigDecimal(limit))
        .param("margin", request.marginRateBps())
        .param("opensAt", utc(request.opensAt().truncatedTo(ChronoUnit.MICROS)))
        .param("closesAt", utc(request.closesAt().truncatedTo(ChronoUnit.MICROS)))
        .query((row, index) ->
            new Created(
                row.getObject("id", UUID.class), row.getString("status"), row.getLong("version")))
        .single();
  }

  public Optional<PublicationState> lockForPublication(UUID id) {
    return jdbc.sql(
            """
            SELECT status, version, opens_at, closes_at, disclosure_ref
            FROM broker.offerings WHERE id = :id FOR UPDATE
            """)
        .param("id", id)
        .query((row, index) ->
            new PublicationState(
                row.getString("status"),
                row.getLong("version"),
                row.getObject("opens_at", OffsetDateTime.class),
                row.getObject("closes_at", OffsetDateTime.class),
                row.getString("disclosure_ref")))
        .optional();
  }

  public boolean hasEffectiveFiling(UUID id, Instant now) {
    return jdbc.sql(
            """
            SELECT COALESCE((
              SELECT effective_at <= :now FROM broker.offering_filings
              WHERE offering_id = :id AND decision = 'APPROVED'
                AND length(btrim(external_reference)) > 0
              ORDER BY effective_at DESC NULLS FIRST LIMIT 1
            ), FALSE)
            """)
        .param("id", id)
        .param("now", utc(now))
        .query(Boolean.class)
        .single();
  }

  public Published publish(UUID id, Instant now) {
    return jdbc.sql(
            """
            UPDATE broker.offerings SET status = 'PUBLISHED', version = version + 1, published_at = :now
            WHERE id = :id RETURNING id, status, published_at
            """)
        .param("id", id)
        .param("now", utc(now))
        .query((row, index) ->
            new Published(
                row.getObject("id", UUID.class),
                row.getString("status"),
                row.getObject("published_at", OffsetDateTime.class).toInstant()))
        .single();
  }

  public boolean exists(UUID offeringId) {
    return jdbc.sql("SELECT EXISTS (SELECT 1 FROM broker.offerings WHERE id = :id)")
        .param("id", offeringId)
        .query(Boolean.class)
        .single();
  }

  public Subscriptions findSubscriptions(UUID offeringId, SubscriptionFilter filter) {
    String where =
        """
        FROM broker.subscriptions
        WHERE offering_id = :id AND (CAST(:status AS TEXT) IS NULL OR status = :status)
        """;
    String status = filter.status() == null ? null : filter.status().name();
    long count =
        jdbc.sql("SELECT count(*) " + where)
            .param("id", offeringId)
            .param("status", status, Types.VARCHAR)
            .query(Long.class)
            .single();
    var items =
        jdbc.sql(
                "SELECT id, quantity, status "
                    + where
                    + """
                    ORDER BY received_at, id LIMIT :size OFFSET :offset
                    """)
            .param("id", offeringId)
            .param("status", status, Types.VARCHAR)
            .param("size", filter.size())
            .param("offset", (long) filter.page() * filter.size())
            .query((row, index) ->
                new Subscription(
                    row.getObject("id", UUID.class),
                    row.getBigDecimal("quantity").toBigIntegerExact().toString(),
                    SubscriptionStatus.valueOf(row.getString("status"))))
            .list();
    return new Subscriptions(List.copyOf(items), filter.page(), filter.size(), count);
  }

  private OffsetDateTime utc(Instant instant) {
    return instant.atOffset(ZoneOffset.UTC);
  }

  public record PublicationState(
      String status,
      long version,
      OffsetDateTime opensAt,
      OffsetDateTime closesAt,
      String disclosureRef) {}
}
