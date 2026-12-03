package com.woncoin.broker.closeout.service;

import static com.woncoin.broker.blockchain.service.IssuanceChain.field;

import com.woncoin.broker.blockchain.repository.SettlementSnapshotRepository;
import com.woncoin.broker.blockchain.service.IssuanceChain;
import com.woncoin.broker.blockchain.service.SettlementReconciliation.*;
import com.woncoin.broker.closeout.repository.CloseoutRepository;
import com.woncoin.broker.closeout.repository.CloseoutRepository.*;
import com.woncoin.common.exception.BusinessException;
import java.math.BigInteger;
import java.util.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import org.web3j.crypto.Hash;
import tools.jackson.databind.JsonNode;

@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "blockchain.dispatch.enabled", havingValue = "true")
@Slf4j
public class CloseoutWorker {
  private static final String REDEEMED =
      Hash.sha3String("RedemptionCompleted(bytes32,bytes32,uint256)");
  private static final String TRANSFER = Hash.sha3String("Transfer(address,address,uint256)");
  private static final String ZERO = "0x" + "0".repeat(64);
  private final CloseoutRepository repository;
  private final CloseoutService service;
  private final IssuanceChain chain;
  private final SettlementSnapshotRepository snapshots;
  private final TransactionTemplate transaction;
  private final JdbcClient jdbc;

  @Scheduled(fixedDelayString = "${blockchain.dispatch.poll-delay}")
  @SchedulerLock(name = "broker-closeout-reconciliation")
  public void poll() {
    for (UUID id : repository.pending()) {
      try {
        transaction.executeWithoutResult(tx -> advance(id));
      } catch (BusinessException | DataAccessException | IllegalStateException e) {
        log.warn("Closeout deferred for {}", id);
      }
    }
  }

  void advance(UUID id) {
    var item = service.locked(id);
    if (repository.failed(id)) {
      repository.state(id, "FAILED");
      return;
    }
    switch (item.status()) {
      case "PREPARING", "BLOCKED" -> service.prepare(id);
      case "PAUSING" ->
          repository
              .finalized(id, "CLOSEOUT_PAUSE", "PAUSE")
              .ifPresent(attempt -> freeze(item, attempt));
      case "REDEEMING" ->
          repository
              .finalized(id, "REDEMPTION", "REDEEM")
              .ifPresent(attempt -> apply(item, attempt));
      default -> {}
    }
  }

  private void freeze(Closeout item, Attempt attempt) {
    if (!repository.blockers(item.security()).isEmpty() || receipt(attempt) == null) return;
    String token = service.contract(item.security(), "Token");
    var holdings = repository.holdings(item.security());
    BigInteger total =
        holdings.stream().map(Holding::units).reduce(BigInteger.ZERO, BigInteger::add);
    if (!chain.paused(token, attempt.block())
        || total.signum() == 0
        || !total.equals(chain.supply(token, attempt.block()))
        || holdings.stream()
            .anyMatch(line ->
                line.wallet() == null
                    || !line.units()
                        .equals(chain.balance(token, line.wallet(), attempt.block())))) {
      ledgerStatus(item, "MISMATCH");
      return;
    }
    var balances = new HashMap<UUID, BigInteger>();
    holdings.forEach(line -> balances.put(line.account(), line.units()));
    UUID snapshot =
        snapshot(
            item,
            attempt,
            total,
            burned(item),
            balances,
            holdings.stream()
                .map(line ->
                    new Balance(line.account(), line.units(), line.units(), BigInteger.ZERO))
                .toList(),
            repository.version(item.security()));
    repository.freeze(
        item, snapshot, CloseoutService.digest(token, total, holdings), total, holdings);
    repository.completed(attempt.operation());
  }

  private void apply(Closeout item, Attempt attempt) {
    JsonNode receipt = receipt(attempt);
    if (receipt == null) return;
    var manifest = service.manifest(item.id());
    var lines = repository.manifest(item.id());
    String token = manifest.tokenAddress();
    String target = service.contract(item.security(), "FinalRedemption");
    var indices =
        burnIndices(
            receipt, attempt, target, token, manifest.workKey(), item.hash(), item.total(), lines);
    if (indices.size() != lines.size()) {
      mismatch(item, attempt, "BC-006");
      return;
    }
    if (chain.supply(token, attempt.block()).signum() != 0
        || lines.stream()
            .anyMatch(line -> chain.balance(token, line.wallet(), attempt.block()).signum() != 0)) {
      mismatch(item, attempt, "BC-008");
      return;
    }
    if (!repository.holdings(item.security()).equals(lines)) {
      mismatch(item, attempt, "BC-008");
      return;
    }
    long version = repository.version(item.security()) + 1;
    for (var line : lines) {
      int index = indices.get(line.wallet());
      int changed =
          jdbc.sql(
                  """
                  UPDATE broker.positions SET confirmed_quantity=0,ledger_version=?
                  WHERE security_id=? AND account_id=? AND confirmed_quantity=? AND reserved_quantity=0
                  """)
              .params(version, item.security(), line.account(), line.units())
              .update();
      if (changed != 1) throw new IllegalStateException("Closeout position changed");
      jdbc.sql(
              """
              INSERT INTO broker.rights_ledger_entries(account_id,security_id,operation_id,tx_hash,log_index,signed_quantity,ledger_version,entry_type)
              VALUES (?,?,?,?,?,?,?,'BURN')
              """)
          .params(
              line.account(),
              item.security(),
              attempt.operation(),
              attempt.hash(),
              index,
              line.units().negate(),
              version)
          .update();
      jdbc.sql(
              """
              INSERT INTO broker.chain_events(attempt_id,chain_id,tx_hash,log_index,emitter_address,event_signature,block_hash,
                  block_number,decoded_payload,status)
              VALUES (?,11155111,?,?,?,?,?,?,jsonb_build_object('from',CAST(? AS text),
                  'to',CAST(? AS text),'quantity',CAST(? AS text)),'FINALIZED')
              """)
          .params(
              attempt.attempt(),
              attempt.hash(),
              index,
              token,
              TRANSFER,
              attempt.block(),
              attempt.height(),
              line.wallet(),
              "0x" + "0".repeat(40),
              line.units().toString())
          .update();
    }
    if (!repository.holdings(item.security()).isEmpty())
      throw new IllegalStateException("Residual closeout positions");
    var balances = new HashMap<UUID, BigInteger>();
    lines.forEach(line -> balances.put(line.account(), BigInteger.ZERO));
    snapshot(
        item,
        attempt,
        BigInteger.ZERO,
        burned(item),
        balances,
        lines.stream()
            .map(line ->
                new Balance(line.account(), BigInteger.ZERO, BigInteger.ZERO, BigInteger.ZERO))
            .toList(),
        version);
    jdbc.sql(
            "UPDATE broker.closeouts SET status='COMPLETED',ledger_status='APPLIED',completed_at=now() WHERE id=?")
        .param(item.id())
        .update();
    jdbc.sql(
            "UPDATE broker.securities SET lifecycle_status='EXTINGUISHED',version=version+1 WHERE id=?")
        .param(item.security())
        .update();
    repository.completed(attempt.operation());
  }

  private JsonNode receipt(Attempt attempt) {
    JsonNode receipt = chain.receipt(attempt.hash());
    return !receipt.isNull()
            && "0x1".equals(field(receipt, "status"))
            && attempt.block().equals(field(receipt, "blockHash"))
            && chain.isCanonical(receipt, attempt.block())
        ? receipt
        : null;
  }

  private BigInteger burned(Closeout item) {
    return jdbc.sql(
            "SELECT coalesce(-sum(signed_quantity),0) FROM broker.rights_ledger_entries WHERE security_id=? AND entry_type='BURN'")
        .param(item.security())
        .query(java.math.BigDecimal.class)
        .single()
        .toBigIntegerExact();
  }

  private UUID snapshot(
      Closeout item,
      Attempt attempt,
      BigInteger supply,
      BigInteger burned,
      Map<UUID, BigInteger> balances,
      List<Balance> compared,
      long version) {
    return snapshots.save(
        attempt.operation(),
        item.security(),
        new ChainBalances(attempt.block(), attempt.height(), supply, burned, balances),
        version,
        compared,
        Outcome.MATCHED);
  }

  private void ledgerStatus(Closeout item, String status) {
    jdbc.sql("UPDATE broker.closeouts SET ledger_status=? WHERE id=?")
        .params(status, item.id())
        .update();
  }

  private void mismatch(Closeout item, Attempt attempt, String error) {
    ledgerStatus(item, "MISMATCH");
    jdbc.sql("UPDATE broker.closeouts SET status='RECONCILING' WHERE id=?")
        .param(item.id())
        .update();
    jdbc.sql(
            "UPDATE broker.chain_operations SET status='ON_HOLD',phase='RECONCILE',failure_code=?,updated_at=now() WHERE id=?")
        .params(error, attempt.operation())
        .update();
  }

  static Map<String, Integer> burnIndices(
      JsonNode receipt,
      Attempt attempt,
      String target,
      String token,
      String key,
      String statement,
      BigInteger total,
      List<Holding> lines) {
    var expected = new HashMap<String, Holding>();
    for (var line : lines) expected.put("0x" + "0".repeat(24) + line.wallet().substring(2), line);
    var indices = new HashMap<String, Integer>();
    int completed = 0;
    for (JsonNode log : receipt.path("logs")) {
      var topics = log.path("topics");
      String signature = topics.path(0).stringValue("");
      boolean redemption = target.equals(field(log, "address")) && REDEEMED.equals(signature);
      boolean transfer = token.equals(field(log, "address")) && TRANSFER.equals(signature);
      if (!redemption && !transfer) continue;
      if (topics.size() != 3
          || !attempt.hash().equals(field(log, "transactionHash"))
          || !attempt.block().equals(field(log, "blockHash"))
          || log.path("removed").booleanValue(false)) return Map.of();
      String first = topics.path(1).stringValue("");
      String second = topics.path(2).stringValue("");
      String data = field(log, "data");
      if (redemption) {
        if (!key.equals(first)
            || !statement.equals(second)
            || !("0x" + IssuanceChain.word(total)).equals(data)) return Map.of();
        completed++;
      } else {
        var line = expected.get(first);
        String index = field(log, "logIndex");
        if (line == null
            || !ZERO.equals(second)
            || !("0x" + IssuanceChain.word(line.units())).equals(data)
            || !index.matches("0x[0-9a-f]{1,7}")
            || indices.putIfAbsent(line.wallet(), Integer.parseInt(index.substring(2), 16)) != null)
          return Map.of();
      }
    }
    return completed == 1 && indices.values().stream().distinct().count() == indices.size()
        ? indices
        : Map.of();
  }
}
