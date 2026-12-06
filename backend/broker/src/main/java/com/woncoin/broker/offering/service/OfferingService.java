package com.woncoin.broker.offering.service;

import static com.woncoin.broker.offering.service.OfferingErrorCode.CONFLICT;
import static com.woncoin.broker.offering.service.OfferingErrorCode.NOT_FOUND;
import static com.woncoin.broker.offering.service.OfferingErrorCode.REQUIREMENTS_NOT_MET;
import static com.woncoin.common.exception.CommonErrorCode.INVALID_INPUT;

import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.outbox.CompanyDecisionRelayConfig;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.broker.offering.dto.OfferingRequests.Create;
import com.woncoin.broker.offering.dto.OfferingRequests.Publish;
import com.woncoin.broker.offering.dto.OfferingRequests.SubscriptionFilter;
import com.woncoin.broker.offering.dto.OfferingResponses.Created;
import com.woncoin.broker.offering.dto.OfferingResponses.Published;
import com.woncoin.broker.offering.dto.OfferingResponses.Subscriptions;
import com.woncoin.broker.offering.repository.OfferingRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.integration.OutboxWriter;
import com.woncoin.common.mts.PublicOfferings.Filter;
import com.woncoin.common.mts.PublicOfferings.Offering;
import com.woncoin.common.mts.PublicOfferings.Page;
import java.math.BigInteger;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class OfferingService {

  private static final BigInteger MAX_QUANTITY =
      BigInteger.ONE.shiftLeft(256).subtract(BigInteger.ONE);

  private final OfferingRepository repository;
  private final BrokerIdempotencyService idempotency;
  private final BrokerStaffAccess staff;
  private final OutboxWriter outbox;
  private final Clock clock;

  private record OfferingLinked(UUID projectId, UUID offeringId, Instant linkedAt) {}

  @Transactional
  public Created create(String actor, String key, Create request) {
    staff.requireActiveStaff(actor);
    return idempotency.execute(
        actor,
        "/api/v1/offerings",
        key,
        request,
        HttpStatus.CREATED,
        Created.class,
        () -> createOffering(request));
  }

  @Transactional
  public Published publish(String actor, String key, UUID id, Publish request) {
    staff.requireActiveStaff(actor);
    return idempotency.execute(
        actor,
        "/api/v1/offerings/" + id + "/publications",
        key,
        request,
        HttpStatus.OK,
        Published.class,
        () -> publishOffering(id, request.expectedVersion()));
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Subscriptions subscriptions(String actor, UUID id, SubscriptionFilter filter) {
    staff.requireActiveStaff(actor);
    if (!repository.exists(id)) {
      throw new BusinessException(NOT_FOUND);
    }
    return repository.findSubscriptions(id, filter);
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Page publicOfferings(Filter filter) {
    return repository.publicOfferings(filter);
  }

  @Transactional(readOnly = true)
  public Offering publicOffering(UUID id) {
    return repository
        .publicOffering(id)
        .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
  }

  private Created createOffering(Create request) {
    BigInteger quantity = new BigInteger(request.targetQuantity());
    BigInteger limit = new BigInteger(request.subscriptionLimit());
    if (quantity.compareTo(MAX_QUANTITY) > 0
        || limit.compareTo(quantity) > 0
        || !request
            .closesAt()
            .truncatedTo(ChronoUnit.MICROS)
            .isAfter(request.opensAt().truncatedTo(ChronoUnit.MICROS))
        || request.opensAt().isBefore(clock.instant())) {
      throw new BusinessException(INVALID_INPUT);
    }
    UUID applicationId = request.applicationId();
    var application =
        repository
            .lockApplication(applicationId)
            .orElseThrow(() -> new BusinessException(NOT_FOUND));
    if (!"APPROVED".equals(application.status())
        || !repository.hasAcceptedContract(applicationId)) {
      throw new BusinessException(REQUIREMENTS_NOT_MET);
    }
    if (repository.hasActiveOffering(applicationId)) {
      throw new BusinessException(CONFLICT);
    }
    var created = repository.create(request, quantity, limit);
    outbox.append(
        CompanyDecisionRelayConfig.PROJECT_OFFERING_LINKED,
        application.projectId().toString(),
        new OfferingLinked(
            application.projectId(),
            created.offeringId(),
            clock.instant().truncatedTo(ChronoUnit.MICROS)));
    return created;
  }

  private Published publishOffering(UUID id, long expectedVersion) {
    var offering =
        repository.lockForPublication(id).orElseThrow(() -> new BusinessException(NOT_FOUND));
    if (offering.version() != expectedVersion || !"FILING_APPROVED".equals(offering.status())) {
      throw new BusinessException(CONFLICT);
    }
    var now = clock.instant();
    if (offering.opensAt() == null
        || offering.closesAt() == null
        || !offering.closesAt().toInstant().isAfter(now)
        || offering.disclosureRef() == null
        || offering.disclosureRef().isBlank()
        || !repository.hasEffectiveFiling(id, now)) {
      throw new BusinessException(REQUIREMENTS_NOT_MET);
    }
    return repository.publish(id, now);
  }
}
