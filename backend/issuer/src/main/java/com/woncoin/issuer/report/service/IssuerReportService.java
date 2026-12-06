package com.woncoin.issuer.report.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.issuer.global.client.BrokerIssuerReportClient;
import com.woncoin.issuer.global.paging.PageCondition;
import com.woncoin.issuer.report.dto.BrokerPageQuery;
import com.woncoin.issuer.report.dto.IssuerReports.*;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class IssuerReportService {
  private final ReportAccessService access;
  private final BrokerIssuerReportClient broker;

  public Allocation allocation(long actor, UUID id) {
    return scoped(actor, "offerings", id, "allocation-results", Map.of(), Allocation.class);
  }

  public Issuance issuance(long actor, UUID id) {
    return scoped(actor, "securities", id, "issuance-results", Map.of(), Issuance.class);
  }

  public Funding funding(long actor, UUID id) {
    return scoped(actor, "securities", id, "funding-settlements", Map.of(), Funding.class);
  }

  public Rights overview(long actor, UUID id, Instant asOf) {
    return scoped(
        actor,
        "securities",
        id,
        "overview",
        asOf == null ? Map.of() : Map.of("asOf", asOf),
        Rights.class);
  }

  public Rights rights(long actor, UUID id, Instant asOf) {
    return scoped(
        actor,
        "securities",
        id,
        "rights-summary",
        asOf == null ? Map.of() : Map.of("asOf", asOf),
        Rights.class);
  }

  public Events events(
      long actor, UUID id, Instant from, Instant to, EventType type, int page, int size) {
    if (page < 0 || size < 1 || size > 100)
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    var query = period(from, to, type);
    query.put("page", page);
    query.put("size", size);
    return scoped(actor, "securities", id, "rights-events", query, Events.class);
  }

  public Trading trading(long actor, UUID id, Instant from, Instant to, EventType type) {
    return scoped(
        actor, "securities", id, "trading-summary", period(from, to, type), Trading.class);
  }

  public Closeout closeout(long actor, UUID id) {
    return scoped(actor, "securities", id, "closeout", Map.of(), Closeout.class);
  }

  public Reviews reviews(long actor, UUID projectId, PageCondition page) {
    return projectScoped(actor, projectId, "reviews", BrokerPageQuery.of(page), Reviews.class);
  }

  public Valuations valuations(long actor, UUID projectId, PageCondition page) {
    return projectScoped(
        actor, projectId, "valuations", BrokerPageQuery.of(page), Valuations.class);
  }

  public Offering offering(long actor, UUID id) {
    return scoped(actor, "offerings", id, "subscription-summary", Map.of(), Offering.class);
  }

  public Distributions distributions(long actor, UUID id, PageCondition page) {
    return scoped(
        actor, "securities", id, "distributions", BrokerPageQuery.of(page), Distributions.class);
  }

  // 경로가 사업 ID라 Broker로 사업을 확인할 필요가 없다. Issuer DB에서 멤버를 확인한 뒤에만 Broker를 부른다.
  private <T> T projectScoped(
      long actor, UUID projectId, String report, Map<String, Object> query, Class<T> type) {
    access.requireActiveUser(actor);
    access.requireProject(actor, projectId);
    return broker.report("projects", projectId, report, projectId, query, type);
  }

  private <T> T scoped(
      long actor,
      String resource,
      UUID id,
      String report,
      Map<String, Object> query,
      Class<T> type) {
    access.requireActiveUser(actor);
    UUID project = broker.project(resource, id);
    access.requireProject(actor, project);
    return broker.report(resource, id, report, project, query, type);
  }

  private static Map<String, Object> period(Instant from, Instant to, EventType type) {
    if (from != null && to != null && !from.isBefore(to))
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    Map<String, Object> query = new LinkedHashMap<>();
    if (from != null) query.put("from", from);
    if (to != null) query.put("to", to);
    if (type != null) query.put("eventType", type.name());
    return query;
  }
}
