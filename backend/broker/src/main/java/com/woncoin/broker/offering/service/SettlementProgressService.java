package com.woncoin.broker.offering.service;

import com.woncoin.broker.offering.dto.SettlementProgress;
import com.woncoin.broker.offering.dto.SettlementProgress.Action;
import com.woncoin.broker.offering.repository.OfferingDocumentRepository.View;
import com.woncoin.broker.offering.repository.SettlementProgressRepository;
import com.woncoin.broker.offering.repository.SettlementProgressRepository.Row;
import com.woncoin.broker.securities.service.SecurityService;
import java.time.Clock;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class SettlementProgressService {
  private final SettlementProgressRepository repository;
  private final Clock clock;

  @Transactional(readOnly = true)
  public Map<UUID, Row> rows(List<View> views) {
    return repository.byOffering(views.stream().map(View::id).toList());
  }

  public SettlementProgress describe(View view, Row row, boolean includeActions) {
    if (row == null) return null;
    return new SettlementProgress(
        row.securityId(),
        subscriptionStatus(view),
        row.subscriptionCount(),
        row.requestedQuantity(),
        row.allocation(),
        row.payment(),
        row.registration(),
        row.registrationReference(),
        row.issuance(),
        row.payout(),
        includeActions ? actions(view, row) : Map.of());
  }

  private String subscriptionStatus(View view) {
    if (view.publishedAt() == null) return null;
    if ("CANCELLED".equals(view.status())) return "CANCELLED";
    var now = clock.instant();
    if (view.opensAt() == null || view.closesAt() == null) return null;
    if (now.isBefore(view.opensAt())) return "SCHEDULED";
    return now.isBefore(view.closesAt()) ? "OPEN" : "CLOSED";
  }

  private Map<String, Action> actions(View view, Row row) {
    Map<String, Action> links = new HashMap<>();
    String offering = "/api/v1/offerings/" + view.id();
    String security = "/api/v1/securities/" + row.securityId();
    if (row.securityId() == null && SecurityService.acceptsOfferingStatus(view.status())) {
      links.put("createSecurity", new Action("POST", "/api/v1/securities"));
    }
    if (row.allocation() == null
        && "CLOSED".equals(subscriptionStatus(view))
        && List.of("PUBLISHED", "OPEN", "CLOSED").contains(view.status())) {
      links.put("allocate", new Action("POST", offering + "/allocation-runs"));
    }
    if (row.allocation() != null && row.payment() == null && "ALLOCATED".equals(view.status())) {
      links.put("settle", new Action("POST", offering + "/payment-reconciliations"));
    }
    if (row.payment() != null
        && "CONFIRMED".equals(row.payment().status())
        && view.targetQuantity().equals(row.payment().validPaidQuantity())
        && row.registration() == null) {
      links.put("register", new Action("POST", offering + "/electronic-registrations"));
    }
    if (row.registration() != null && "REQUESTED".equals(row.registration().status())) {
      links.put(
          "decide",
          new Action(
              "POST",
              "/api/v1/electronic-registrations/"
                  + row.registration().registrationId()
                  + "/decisions"));
    }
    if (row.registration() != null
        && "APPROVED".equals(row.registration().status())
        && row.issuance() == null
        && row.securityId() != null
        && List.of("PREPARING", "READY_FOR_ISSUANCE").contains(row.lifecycleStatus())) {
      links.put("issue", new Action("POST", security + "/issuances"));
    }
    if (row.issuance() != null) {
      if ("WAITING_APPROVAL".equals(row.issuance().status())) {
        links.put(
            "approve",
            new Action(
                "POST", "/api/v1/issuances/" + row.issuance().issuanceId() + "/owner-approvals"));
      }
      if ("COMPLETED".equals(row.issuance().status())
          && "APPLIED".equals(row.issuance().ledgerStatus())
          && row.issuance().reconciledAt() != null
          && row.payout() == null) {
        links.put("pay", new Action("POST", security + "/funding-payouts"));
      }
    }
    return links;
  }
}
