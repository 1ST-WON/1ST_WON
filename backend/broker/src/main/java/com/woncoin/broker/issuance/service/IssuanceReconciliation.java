package com.woncoin.broker.issuance.service;

import static com.woncoin.broker.blockchain.service.IssuanceChain.field;

import com.woncoin.broker.blockchain.repository.SettlementSnapshotRepository;
import com.woncoin.broker.blockchain.service.IssuanceChain;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.*;
import com.woncoin.broker.global.outbox.CompanyDecisionRelayConfig;
import com.woncoin.broker.issuance.repository.IssuanceRepository;
import com.woncoin.broker.issuance.repository.IssuanceRepository.Attempt;
import com.woncoin.broker.issuance.repository.IssuanceRepository.Line;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.integration.OutboxWriter;
import java.math.BigInteger;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;

@Slf4j
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "blockchain.dispatch.enabled", havingValue = "true")
public class IssuanceReconciliation {
  private static final String ISSUED = IssuanceChain.ALLOCATION_ISSUED_TOPIC;
  private static final String TRANSFER = IssuanceChain.TRANSFER_TOPIC;
  private static final String ZERO = "0x" + "0".repeat(64);

  private final IssuanceRepository repository;
  private final IssuanceService service;
  private final IssuanceChain chain;
  private final SettlementSnapshotRepository snapshots;
  private final TransactionTemplate transaction;
  private final JdbcClient jdbc;
  private final OutboxWriter outbox;

  private record SecurityIssued(UUID projectId, UUID securityId, Instant issuedAt) {}

  @Scheduled(fixedDelayString = "${blockchain.dispatch.poll-delay}")
  @SchedulerLock(name = "broker-issuance-reconciliation")
  public void poll() {
    for (UUID id : repository.pendingReconciliation()) {
      try {
        reconcile(id);
      } catch (BusinessException | IllegalStateException e) {
        log.warn("Issuance reconciliation deferred for {}", id);
      } catch (org.springframework.dao.DataAccessException e) {
        log.warn("Issuance ledger update deferred for {}", id);
      }
    }
  }

  void reconcile(UUID id) {
    var current = repository.finalized(id);
    if (current.isEmpty()) return;
    Attempt attempt = current.get();
    var issue = repository.find(id).orElseThrow();
    var manifest = service.manifest(id);
    String target =
        repository
            .contract(issue.security(), "InitialIssuance")
            .orElseThrow(IllegalStateException::new);
    var lines = repository.lines(id);
    JsonNode receipt = chain.receipt(attempt.hash());
    if (receipt.isNull()
        || !attempt.block().equals(field(receipt, "blockHash"))
        || !chain.isCanonical(receipt, attempt.block())) return;
    var indices =
        mintIndices(
            receipt,
            attempt,
            target,
            manifest.tokenAddress(),
            manifest.workKey(),
            issue.hash(),
            issue.total(),
            lines);
    if (indices.size() != lines.size()) {
      markMismatch(id, attempt, "BC-006");
      return;
    }
    if (!issue.total().equals(chain.supply(manifest.tokenAddress(), attempt.block()))) {
      markMismatch(id, attempt, "BC-008");
      return;
    }
    for (Line line : lines) {
      if (!line.quantity()
          .equals(chain.balance(manifest.tokenAddress(), line.wallet(), attempt.block()))) {
        markMismatch(id, attempt, "BC-008");
        return;
      }
    }
    transaction.executeWithoutResult(tx ->
        apply(
            id, issue.security(), manifest.tokenAddress(), issue.total(), attempt, lines, indices));
  }

  private void markMismatch(UUID id, Attempt attempt, String code) {
    transaction.executeWithoutResult(tx -> {
      repository.lockSecurity(repository.find(id).orElseThrow().security());
      if (repository.finalized(id).filter(attempt::equals).isEmpty()) return;
      jdbc.sql(
              "UPDATE broker.initial_issuances SET status='ON_HOLD',phase='VERIFY_EVENT',ledger_status='MISMATCH' WHERE id=?")
          .param(id)
          .update();
      jdbc.sql(
              "UPDATE broker.chain_operations SET status='ON_HOLD',phase='VERIFY_EVENT',failure_code=?,updated_at=now() WHERE id=?")
          .params(code, attempt.operation())
          .update();
    });
  }

  static Map<String, Integer> mintIndices(
      JsonNode receipt,
      Attempt attempt,
      String issuance,
      String token,
      String work,
      String manifest,
      BigInteger total,
      List<Line> lines) {
    if (!"0x1".equals(field(receipt, "status"))) return Map.of();
    Map<String, BigInteger> expected = new HashMap<>();
    for (Line line : lines)
      expected.put("0x" + "0".repeat(24) + line.wallet().substring(2), line.quantity());
    Map<String, Integer> indices = new HashMap<>();
    int approvalCount = 0;
    for (JsonNode log : receipt.path("logs")) {
      var topics = log.path("topics");
      String emitter = field(log, "address");
      String signature = topics.path(0).stringValue("");
      boolean issued = issuance.equals(emitter) && ISSUED.equals(signature);
      boolean transfer = token.equals(emitter) && TRANSFER.equals(signature);
      if (!issued && !transfer) continue;
      if (topics.size() != 3
          || !attempt.hash().equals(field(log, "transactionHash"))
          || !attempt.block().equals(field(log, "blockHash"))
          || log.path("removed").booleanValue(false)) return Map.of();
      String data = field(log, "data");
      String first = topics.path(1).stringValue("");
      String second = topics.path(2).stringValue("");
      if (issued) {
        if (!work.equals(first)
            || !manifest.equals(second)
            || !("0x" + IssuanceChain.word(total)).equals(data)) return Map.of();
        approvalCount++;
      } else {
        BigInteger quantity = expected.get(second);
        String index = field(log, "logIndex");
        if (!ZERO.equals(first)
            || quantity == null
            || !("0x" + IssuanceChain.word(quantity)).equals(data)
            || !index.matches("0x[0-9a-f]{1,7}")
            || indices.putIfAbsent(
                    "0x" + second.substring(26), Integer.parseInt(index.substring(2), 16))
                != null) return Map.of();
      }
    }
    return approvalCount == 1 && indices.values().stream().distinct().count() == indices.size()
        ? indices
        : Map.of();
  }

  private void apply(
      UUID id,
      UUID security,
      String token,
      BigInteger total,
      Attempt attempt,
      List<Line> lines,
      Map<String, Integer> indices) {
    if (!"ISSUING".equals(repository.lockSecurity(security).orElseThrow())
        || repository.finalized(id).filter(attempt::equals).isEmpty()) return;
    long version =
        jdbc.sql(
                "SELECT coalesce(max(ledger_version),0)+1 FROM broker.rights_ledger_entries WHERE security_id=?")
            .param(security)
            .query(Long.class)
            .single();
    Map<UUID, BigInteger> quantities = new HashMap<>();
    for (Line line : lines) {
      jdbc.sql(
              """
              INSERT INTO broker.positions(account_id,security_id,confirmed_quantity,ledger_version)
              VALUES (?,?,?,?) ON CONFLICT (account_id,security_id) DO UPDATE
              SET confirmed_quantity=EXCLUDED.confirmed_quantity,ledger_version=EXCLUDED.ledger_version
              WHERE broker.positions.confirmed_quantity=0 AND broker.positions.reserved_quantity=0
              """)
          .params(line.account(), security, line.quantity(), version)
          .update();
      jdbc.sql(
              """
              INSERT INTO broker.rights_ledger_entries(account_id,security_id,operation_id,tx_hash,log_index,signed_quantity,ledger_version,entry_type)
              VALUES (?,?,?,?,?,?,?,'ISSUE')
              """)
          .params(
              line.account(),
              security,
              attempt.operation(),
              attempt.hash(),
              indices.get(line.wallet()),
              line.quantity(),
              version)
          .update();
      jdbc.sql(
              """
              INSERT INTO broker.chain_events(attempt_id,chain_id,tx_hash,log_index,emitter_address,
                event_signature,block_hash,block_number,decoded_payload,status)
              VALUES (?,11155111,?,?,?,?,?,?,jsonb_build_object('from',CAST(? AS text),
                'to',CAST(? AS text),'quantity',CAST(? AS text)),'FINALIZED')
              """)
          .params(
              attempt.attempt(),
              attempt.hash(),
              indices.get(line.wallet()),
              token,
              TRANSFER,
              attempt.block(),
              attempt.height(),
              "0x" + "0".repeat(40),
              line.wallet(),
              line.quantity().toString())
          .update();
      quantities.put(line.account(), line.quantity());
    }
    var ledger =
        jdbc.sql(
                "SELECT account_id,confirmed_quantity FROM broker.positions WHERE security_id=? AND confirmed_quantity<>0")
            .param(security)
            .query((r, i) ->
                Map.entry(r.getObject(1, UUID.class), r.getBigDecimal(2).toBigIntegerExact()))
            .list();
    var actual = new HashMap<UUID, BigInteger>();
    ledger.forEach(entry -> actual.put(entry.getKey(), entry.getValue()));
    if (!quantities.equals(actual))
      throw new IllegalStateException("Issuance ledger does not match manifest");
    snapshots.save(
        attempt.operation(),
        security,
        new ChainBalances(attempt.block(), attempt.height(), total, BigInteger.ZERO, quantities),
        version,
        lines.stream()
            .map(line ->
                new Balance(
                    line.account(), line.quantity(), actual.get(line.account()), BigInteger.ZERO))
            .toList(),
        Outcome.MATCHED);
    var issuedAt =
        jdbc.sql(
                "UPDATE broker.initial_issuances SET status='COMPLETED',phase='RECONCILE',ledger_status='APPLIED',issued_at=now(),reconciled_at=now() WHERE id=? RETURNING issued_at")
            .param(id)
            .query(OffsetDateTime.class)
            .single()
            .toInstant();
    jdbc.sql(
            "UPDATE broker.chain_operations SET status='COMPLETED',phase='RECONCILE',completed_at=now(),updated_at=now() WHERE id=?")
        .param(attempt.operation())
        .update();
    jdbc.sql("UPDATE broker.securities SET lifecycle_status='ISSUED',version=version+1 WHERE id=?")
        .param(security)
        .update();
    UUID project =
        jdbc.sql(
                """
                SELECT r.external_project_id FROM broker.securities s
                JOIN broker.offerings o ON o.id=s.offering_id
                JOIN broker.issuance_applications a ON a.id=o.application_id
                JOIN broker.project_reviews r ON r.id=a.review_id
                WHERE s.id=?
                """)
            .param(security)
            .query(UUID.class)
            .single();
    outbox.append(
        CompanyDecisionRelayConfig.PROJECT_SECURITY_ISSUED,
        project.toString(),
        new SecurityIssued(project, security, issuedAt));
  }
}
