package com.woncoin.broker.distribution.service;

import com.woncoin.broker.distribution.dto.DistributionPayments.*;
import com.woncoin.broker.distribution.repository.DistributionPaymentRepository;
import com.woncoin.broker.distribution.repository.DistributionPaymentRepository.Data;
import com.woncoin.broker.global.client.IssuerCompanyClient;
import com.woncoin.broker.global.idempotency.BrokerIdempotencyService;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class DistributionPaymentService {
  private final DistributionPaymentRepository rounds;
  private final BrokerStaffAccess staff;
  private final BrokerIdempotencyService idempotency;
  private final IssuerCompanyClient issuer;
  private final Clock clock;

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Page list(String actor, Filter filter, String company, int page, int size) {
    staff.requireActiveStaff(actor);
    if (page < 0
        || size < 1
        || size > 100
        || (long) page * size > Integer.MAX_VALUE
        || company != null && (company.length() > 100 || company.indexOf(0) >= 0)
        || filter.productName() != null
            && (filter.productName().length() > 100 || filter.productName().indexOf(0) >= 0)) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    Map<UUID, String> names = new HashMap<>();
    List<UUID> companyIds = null;
    if (company != null && !company.isBlank()) {
      String query = company.strip().toLowerCase(Locale.ROOT);
      companyIds =
          rounds.companyIds(filter).stream()
              .filter(id -> {
                String name = companyName(id, names);
                return name != null && name.toLowerCase(Locale.ROOT).contains(query);
              })
              .toList();
      if (companyIds.isEmpty()) {
        return new Page(List.of(), page, size, 0, new Counts(0, 0, 0, 0));
      }
    }
    var counts = rounds.counts(filter, companyIds);
    var items =
        rounds.list(filter, companyIds, page, size).stream()
            .map(row -> round(row, companyName(row.companyId(), names)))
            .toList();
    return new Page(
        items,
        page,
        size,
        filter.status() == null ? counts.total() : rounds.count(filter, companyIds),
        counts);
  }

  public Detail detail(String actor, UUID id) {
    staff.requireActiveStaff(actor);
    var row = data(id);
    var history = new ArrayList<History>();
    addHistory(history, "CONFIRMED", row.confirmedAt());
    addHistory(history, "PAYOUT_REQUESTED", row.requestedAt());
    addHistory(history, "COMPLETED", row.completedAt());
    String issuerAmount =
        row.status() == RoundStatus.PENDING
                || row.status() == RoundStatus.ON_HOLD && row.holders() == 0
            ? null
            : row.amount().subtract(row.payable()).toString();
    return new Detail(
        round(row, companyName(row.companyId(), new HashMap<>())),
        row.holders(),
        row.quantity().toString(),
        row.amount().toString(),
        issuerAmount,
        List.copyOf(history));
  }

  @Transactional
  public Confirmed confirm(String actor, String key, UUID id, Confirm request) {
    staff.lockActiveStaff(actor);
    return idempotency.execute(
        actor,
        "/api/v1/distributions/" + id + "/confirmations",
        key,
        request,
        HttpStatus.OK,
        Confirmed.class,
        () -> {
          var round =
              rounds.lock(id).orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
          if (round.status() != RoundStatus.CALCULATED || round.version() != request.version()) {
            throw new BusinessException(CommonErrorCode.STATE_CONFLICT);
          }
          if (!rounds.payable(id)) {
            throw new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION);
          }
          return rounds.confirm(id, now());
        });
  }

  @Transactional(propagation = Propagation.MANDATORY)
  public boolean receive(Requested request) {
    return rounds
        .lock(request.roundId())
        .filter(round ->
            round.status() == RoundStatus.CONFIRMED
                && round.version() == request.expectedVersion()
                && request.projectId().equals(round.project())
                && request.requestedBy().equals(round.company()))
        .map(round -> rounds.receive(request, now()))
        .orElse(false);
  }

  @Transactional
  public Result execute(String actor, String key, UUID id, Execute request) {
    staff.lockActiveStaff(actor);
    return idempotency.execute(
        actor,
        "/api/v1/distributions/" + id + "/payments",
        key,
        request,
        HttpStatus.ACCEPTED,
        Result.class,
        () -> {
          var round =
              rounds.lock(id).orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
          if (round.status() == RoundStatus.COMPLETED
              && rounds.requestMatches(id, request.payoutRequestId(), round.company(), "COMPLETED")
              && rounds.creditCash(id) > 0) {
            return result(id, null);
          }
          if (round.status() != RoundStatus.CONFIRMED
              || !rounds.requestMatches(
                  id, request.payoutRequestId(), round.company(), "REQUESTED")) {
            throw new BusinessException(CommonErrorCode.STATE_CONFLICT);
          }
          if (!rounds.payable(id)) {
            throw new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION);
          }
          rounds.pay(id, request.payoutRequestId(), now());
          rounds.creditCash(id);
          return result(id, null);
        });
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Result payments(String actor, UUID id, LineStatus status) {
    staff.requireActiveStaff(actor);
    return result(id, status);
  }

  private Result result(UUID id, LineStatus status) {
    var row = data(id);
    return new Result(id, row.status(), row.paid().toString(), rounds.lines(id, status));
  }

  private Data data(UUID id) {
    return rounds.detail(id).orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
  }

  private String companyName(UUID id, Map<UUID, String> names) {
    if (id != null && !names.containsKey(id)) {
      names.put(id, issuer.get(id).name());
    }
    return names.get(id);
  }

  private static Round round(Data row, String company) {
    return new Round(
        row.id(),
        row.securityId(),
        row.companyId(),
        row.title(),
        company,
        row.status(),
        row.version(),
        row.recordAt(),
        row.confirmedAt(),
        row.requestId(),
        row.recipients(),
        row.payable().toString(),
        row.paid().toString(),
        row.payable().subtract(row.paid()).toString());
  }

  private static void addHistory(List<History> history, String action, Instant at) {
    if (at != null) {
      history.add(new History(action, at));
    }
  }

  private Instant now() {
    return clock.instant().truncatedTo(ChronoUnit.MICROS);
  }
}
