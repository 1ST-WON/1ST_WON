package com.woncoin.broker.blockchain.service;

import static com.woncoin.broker.blockchain.service.ControlFailure.INVALID_DISPATCH;

import com.woncoin.broker.blockchain.dto.DispatchRequest;
import com.woncoin.common.exception.BusinessException;
import java.util.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "blockchain.dispatch.enabled", havingValue = "true")
@Slf4j
public class DispatchWorker {
  private final JdbcTemplate jdbc;
  private final TransactionTemplate db;
  private final ObjectMapper mapper;
  private final DispatchSigner signer;
  private final SepoliaRpc rpc;
  private final SettlementDispatchPreflight settlementPreflight;

  private record Job(
      UUID outbox,
      UUID operation,
      UUID step,
      int sequence,
      DispatchRequest request,
      UUID attempt,
      String state,
      String hash,
      String raw,
      String sender,
      java.math.BigInteger nonce,
      boolean submitted) {
    @Override
    public String toString() {
      return operation.toString();
    }
  }

  @Scheduled(fixedDelayString = "${blockchain.dispatch.poll-delay}")
  @SchedulerLock(name = "broker-chain-dispatch")
  public void poll() {
    List<Job> jobs =
        jdbc.query(
            """
            SELECT b.id,o.id,s.id,s.sequence,b.payload,a.id,a.submission_status,a.tx_hash,e.signed_transaction,a.signer_address,a.nonce,a.submitted_at
            FROM broker.integration_outboxes b JOIN broker.chain_operations o ON o.id::text=b.aggregate_id
            JOIN LATERAL (SELECT * FROM broker.chain_operation_steps WHERE operation_id=o.id AND status<>'COMPLETED'
              ORDER BY sequence LIMIT 1) s ON true
            LEFT JOIN LATERAL (SELECT * FROM broker.chain_attempts WHERE step_id=s.id ORDER BY signed_at DESC LIMIT 1) a ON true
            LEFT JOIN broker.chain_dispatch_envelopes e ON e.attempt_id=a.id
            WHERE b.event_type='CHAIN_DISPATCH' AND b.status='PENDING' AND s.status NOT IN ('FAILED','ON_HOLD')
            ORDER BY b.created_at,b.id
            """,
            (r, i) ->
                new Job(
                    r.getObject(1, UUID.class),
                    r.getObject(2, UUID.class),
                    r.getObject(3, UUID.class),
                    r.getInt(4),
                    mapper.readValue(r.getString(5), DispatchRequest.class),
                    r.getObject(6, UUID.class),
                    r.getString(7),
                    r.getString(8),
                    r.getString(9),
                    r.getString(10),
                    r.getBigDecimal(11) == null ? null : r.getBigDecimal(11).toBigIntegerExact(),
                    r.getTimestamp(12) != null));
    if (jobs.isEmpty()) return;
    rpc.confirmNetwork();
    for (Job job : jobs) {
      try {
        if (job.attempt() == null) prepare(job);
        else track(job);
      } catch (BusinessException | IllegalStateException ex) {
        log.warn("Dispatch delayed for operation {}", job.operation());
      }
    }
  }

  private void prepare(Job j) {
    var call = j.request().calls().get(j.sequence() - 1);
    try {
      signer.verify(j.request(), call);
      String sender = signer.sender(call);
      if (busy(sender)) return;
      var decision = settlementPreflight.evaluate(j.request(), call, sender);
      if (decision != SettlementSigningGuard.Decision.ALLOW) {
        holdSettlement(j, decision);
        return;
      }
      var signed = signer.sign(call, sender);
      db.executeWithoutResult(tx -> {
        jdbc.queryForList("SELECT pg_advisory_xact_lock(hashtextextended(?,11155111))", sender);
        if (busy(sender)
            || usedNonce(sender, signed.nonce())
            || jdbc.update(
                    "UPDATE broker.chain_operation_steps SET status='PROCESSING' WHERE id=? AND status='PENDING'",
                    j.step())
                != 1) return;
        UUID attempt = UUID.randomUUID();
        jdbc.update(
            """
            INSERT INTO broker.chain_attempts(id,operation_id,step_id,chain_id,signer_address,nonce,tx_hash,submission_status,signed_at)
            VALUES (?,?,?,11155111,?,?,?,'SIGNED',now())
            """,
            attempt,
            j.operation(),
            j.step(),
            sender,
            new java.math.BigDecimal(signed.nonce()),
            signed.hash());
        jdbc.update(
            "INSERT INTO broker.chain_dispatch_envelopes VALUES (?,?)", attempt, signed.raw());
        progress(j, "PROCESSING", null);
      });
    } catch (BusinessException ex) {
      if (ex.getErrorCode() == INVALID_DISPATCH
          || (ChainControls.OPERATIONS.contains(j.request().operationType())
              && ex.getErrorCode().getStatus().is4xxClientError())) {
        failUnsigned(j, ex.getErrorCode().getCode());
        return;
      }
      throw ex;
    } catch (IllegalArgumentException ex) {
      failUnsigned(j, "COMMON-007");
    }
  }

  private void failUnsigned(Job j, String failure) {
    db.executeWithoutResult(tx -> {
      if (jdbc.update(
              "UPDATE broker.chain_operation_steps SET status='FAILED',failure_code=? WHERE id=? AND status='PENDING'",
              failure,
              j.step())
          == 1) {
        progress(j, "FAILED", failure);
        delivered(j);
      }
    });
  }

  private void holdSettlement(Job job, SettlementSigningGuard.Decision decision) {
    String failure =
        switch (decision) {
          case INSUFFICIENT_ALLOWANCE -> "TRADE-005";
          case TRADING_RESTRICTED -> "TRADE-004";
          default -> "COMMON-007";
        };
    db.executeWithoutResult(tx -> {
      if (jdbc.update(
              "UPDATE broker.chain_operation_steps SET status='ON_HOLD',failure_code=? WHERE id=? AND status='PENDING'",
              failure,
              job.step())
          == 1) {
        progress(job, "ON_HOLD", failure);
      }
    });
  }

  private boolean usedNonce(String sender, java.math.BigInteger nonce) {
    return Boolean.TRUE.equals(
        jdbc.queryForObject(
            """
            SELECT EXISTS(SELECT 1 FROM broker.chain_attempts WHERE chain_id=11155111 AND signer_address=?
                AND nonce >= ? AND submission_status IN ('FINALIZED','REVERTED'))
            """,
            Boolean.class,
            sender,
            new java.math.BigDecimal(nonce)));
  }

  private boolean busy(String sender) {
    return Boolean.TRUE.equals(
        jdbc.queryForObject(
            """
            SELECT EXISTS(SELECT 1 FROM broker.chain_attempts WHERE chain_id=11155111 AND signer_address=?
              AND submission_status IN ('SIGNED','UNKNOWN','SUBMITTED','MINED'))
            """,
            Boolean.class,
            sender));
  }

  private void track(Job j) {
    var receipt = rpc.rpc("eth_getTransactionReceipt", j.hash());
    if (receipt.isNull()) {
      if ("MINED".equals(j.state())) {
        mark(j, "UNKNOWN");
        return;
      }
      if (!rpc.rpc("eth_getTransactionByHash", j.hash()).isNull()) {
        mark(j, "SUBMITTED");
        return;
      }
      if (j.submitted()
          || ("UNKNOWN".equals(j.state())
              && (j.request().calls().get(j.sequence() - 1).phase()
                      == DispatchRequest.Phase.TRANSFER
                  || ChainControls.OPERATIONS.contains(j.request().operationType())))
          || ("UNKNOWN".equals(j.state())
              && rpc.quantity(rpc.rpc("eth_getTransactionCount", j.sender(), "pending"))
                      .compareTo(j.nonce())
                  > 0)) {
        mark(j, "UNKNOWN");
        return;
      }
      if (ChainControls.OPERATIONS.contains(j.request().operationType())) {
        try {
          signer.verify(j.request(), j.request().calls().get(j.sequence() - 1));
        } catch (BusinessException ex) {
          if (ex.getErrorCode().getStatus().is4xxClientError()) {
            rejectSignedControl(j, ex.getErrorCode().getCode());
            return;
          }
          throw ex;
        } catch (IllegalArgumentException ex) {
          rejectSignedControl(j, "COMMON-007");
          return;
        }
        // RPC 요청 직전에 제출 불명 상태를 남겨 재시작 후 자동 재전송을 차단한다.
        if (!reserveFirstSubmission(j)) return;
      }
      try {
        String hash = rpc.rpc("eth_sendRawTransaction", j.raw()).stringValue("");
        mark(j, j.hash().equalsIgnoreCase(hash) ? "SUBMITTED" : "UNKNOWN");
      } catch (BusinessException ex) {
        mark(j, "UNKNOWN");
      }
      return;
    }
    if (!j.hash().equalsIgnoreCase(receipt.path("transactionHash").stringValue("")))
      throw new IllegalStateException("Invalid receipt");
    String block = receipt.path("blockHash").stringValue("");
    long height = rpc.quantity(receipt.path("blockNumber")).longValueExact();
    int status = rpc.quantity(receipt.path("status")).intValueExact();
    if (status != 0 && status != 1) throw new IllegalStateException("Invalid status");
    mark(j, "MINED");
    if (rpc.finalizedBlockNumber(block).longValueExact() != height) return;
    db.executeWithoutResult(tx -> {
      if (jdbc.update(
              """
              UPDATE broker.chain_attempts SET submission_status=?,receipt_status=?,block_number=?,block_hash=?,
              finalized_at=now(),failure_code=? WHERE id=? AND submission_status='MINED'
              """,
              status == 1 ? "FINALIZED" : "REVERTED",
              status,
              height,
              block,
              status == 1 ? null : "BC-004",
              j.attempt())
          == 0) return;
      jdbc.update(
          "UPDATE broker.chain_operation_steps SET status=?,failure_code=? WHERE id=?",
          status == 1 ? "COMPLETED" : "FAILED",
          status == 1 ? null : "BC-004",
          j.step());
      boolean last = j.sequence() == j.request().calls().size();
      progress(
          j,
          status == 0 ? "FAILED" : last ? "RECONCILING" : "PROCESSING",
          status == 0 ? "BC-004" : null);
      jdbc.update("DELETE FROM broker.chain_dispatch_envelopes WHERE attempt_id=?", j.attempt());
      if (last || status == 0) delivered(j);
    });
  }

  private boolean reserveFirstSubmission(Job job) {
    return Boolean.TRUE.equals(
        db.execute(tx -> {
          if (jdbc.update(
                  """
                  UPDATE broker.chain_attempts SET submission_status='UNKNOWN',failure_code='BC-005'
                  WHERE id=? AND submission_status='SIGNED' AND submitted_at IS NULL
                  """,
                  job.attempt())
              != 1) {
            return false;
          }
          jdbc.update(
              "UPDATE broker.chain_operation_steps SET status='WAITING_FINALITY' WHERE id=?",
              job.step());
          progress(job, "WAITING_FINALITY", "BC-005");
          return true;
        }));
  }

  private void rejectSignedControl(Job job, String failure) {
    db.executeWithoutResult(tx -> {
      if (jdbc.update(
              """
              UPDATE broker.chain_attempts SET submission_status='REJECTED',failure_code=?
              WHERE id=? AND submission_status='SIGNED' AND submitted_at IS NULL
              """,
              failure,
              job.attempt())
          != 1) {
        return;
      }
      jdbc.update(
          "UPDATE broker.chain_operation_steps SET status='FAILED',failure_code=? WHERE id=?",
          failure,
          job.step());
      jdbc.update("DELETE FROM broker.chain_dispatch_envelopes WHERE attempt_id=?", job.attempt());
      progress(job, "FAILED", failure);
      delivered(job);
    });
  }

  private void mark(Job j, String state) {
    db.executeWithoutResult(tx -> {
      if (jdbc.update(
              """
              UPDATE broker.chain_attempts SET submission_status=?,failure_code=?,
              submitted_at=CASE WHEN ?='UNKNOWN' THEN submitted_at ELSE coalesce(submitted_at,now()) END
              WHERE id=? AND submission_status IN ('SIGNED','UNKNOWN','SUBMITTED','MINED')
              """,
              state,
              state.equals("UNKNOWN") ? "BC-005" : null,
              state,
              j.attempt())
          == 0) return;
      jdbc.update(
          "UPDATE broker.chain_operation_steps SET status='WAITING_FINALITY' WHERE id=?", j.step());
      progress(j, "WAITING_FINALITY", state.equals("UNKNOWN") ? "BC-005" : null);
    });
  }

  private void progress(Job j, String state, String failure) {
    jdbc.update(
        "UPDATE broker.chain_operations SET status=?,phase=?,failure_code=?,updated_at=now() WHERE id=?",
        state,
        j.request().calls().get(j.sequence() - 1).phase().name(),
        failure,
        j.operation());
  }

  private void delivered(Job j) {
    jdbc.update(
        "UPDATE broker.integration_outboxes SET status='DELIVERED',delivered_at=now() WHERE id=?",
        j.outbox());
  }
}
