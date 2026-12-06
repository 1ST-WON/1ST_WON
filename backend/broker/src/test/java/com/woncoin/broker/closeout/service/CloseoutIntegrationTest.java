package com.woncoin.broker.closeout.service;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.blockchain.repository.SettlementSnapshotRepository;
import com.woncoin.broker.blockchain.service.IssuanceChain;
import com.woncoin.broker.closeout.dto.CloseoutDtos.*;
import com.woncoin.broker.closeout.repository.CloseoutRepository;
import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.security.JwtTokenProvider;
import java.math.BigInteger;
import java.nio.file.Files;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.web3j.crypto.Hash;
import tools.jackson.databind.ObjectMapper;

@Transactional
@TestPropertySource(
    properties = "BLOCKCHAIN_OWNER_ADDRESS=0x8888888888888888888888888888888888888888")
class CloseoutIntegrationTest extends IntegrationTestSupport {
  private static final UUID SECURITY = UUID.fromString("92000000-0000-4000-8000-000000000010");
  private static final UUID ACCOUNT = UUID.fromString("92000000-0000-4000-8000-000000000006");
  private static final String TOKEN = hex("1", 40),
      TARGET = hex("2", 40),
      PAUSE_BLOCK = hex("3", 64),
      PAUSE_TX = hex("4", 64),
      BURN_BLOCK = hex("5", 64),
      BURN_TX = hex("6", 64),
      APPROVAL = hex("7", 64);
  private static final BigInteger TOTAL = BigInteger.valueOf(10000);
  @Autowired CloseoutService service;
  @Autowired CloseoutRepository repository;
  @Autowired SettlementSnapshotRepository snapshots;
  @Autowired TransactionTemplate transactions;
  @Autowired JdbcTemplate jdbc;
  @Autowired JdbcClient client;
  @Autowired ObjectMapper mapper;
  @Autowired MockMvc mvc;
  @Autowired JwtTokenProvider tokens;
  @MockitoBean IssuanceChain chain;

  @Test
  void blocksOnUnsettledOrderAndReservationBeforePausing() throws Exception {
    // given
    seed();
    String actor = Long.toString(activeStaffId());
    UUID order =
        jdbc.queryForObject(
            """
            INSERT INTO broker.trade_orders(account_id,security_id,side,quantity,limit_price,status)
            VALUES (?,?,'SELL',1,1,'OPEN') RETURNING id
            """,
            UUID.class,
            ACCOUNT,
            SECURITY);
    jdbc.update(
        "INSERT INTO broker.order_reservations(order_id,asset_type,reserved_quantity) VALUES (?,'SECURITY',1)",
        order);
    // when
    var pending = service.start(actor, "start", SECURITY, new Start(0L));
    assertThat(pending.blockers()).contains("OPEN_ORDERS", "ACTIVE_RESERVATIONS");
    assertThat(pending.operations()).isEmpty();
    jdbc.update("UPDATE broker.trade_orders SET status='CANCELLED' WHERE id=?", order);
    service.prepare(pending.closeoutId());
    assertThat(service.status(pending.closeoutId()).operations()).isEmpty();
    jdbc.update("UPDATE broker.order_reservations SET status='RELEASED' WHERE order_id=?", order);
    service.prepare(pending.closeoutId());
    // then
    assertThat(service.status(pending.closeoutId()).operations()).hasSize(1);
    assertThat(
            jdbc.queryForObject(
                "SELECT trading_status FROM broker.securities WHERE id=?", String.class, SECURITY))
        .isEqualTo("CLOSED");
  }

  @Test
  void freezesActualHoldingsRejectsFrozenAccountAndRecordsBurnOnce() throws Exception {
    // given
    seed();
    String actor = Long.toString(activeStaffId());
    var start = service.start(actor, "start", SECURITY, new Start(0L));
    assertThat(service.start(actor, "start", SECURITY, new Start(0L))).isEqualTo(start);
    UUID id = start.closeoutId();
    finalAttempt(start.operations().getFirst(), "PAUSE", PAUSE_TX, PAUSE_BLOCK, 100);
    var pause = mapper.valueToTree(Map.of("status", "0x1", "blockHash", PAUSE_BLOCK));
    when(chain.receipt(PAUSE_TX)).thenReturn(pause);
    when(chain.isCanonical(pause, PAUSE_BLOCK)).thenReturn(true);
    when(chain.paused(TOKEN, PAUSE_BLOCK)).thenReturn(true);
    when(chain.supply(TOKEN, PAUSE_BLOCK)).thenReturn(TOTAL);
    var before = repository.holdings(SECURITY);
    for (var holding : before)
      when(chain.balance(TOKEN, holding.wallet(), PAUSE_BLOCK)).thenReturn(holding.units());
    var worker = new CloseoutWorker(repository, service, chain, snapshots, transactions, client);
    // when
    worker.advance(id);
    var manifest = service.manifest(id);
    assertThat(manifest.amounts()).containsExactly("2497", "2503", "2500", "2500");
    when(chain.verifyRedemptionApproval(
            eq(APPROVAL),
            anyString(),
            eq(TARGET),
            eq(TOKEN),
            eq(manifest.statementHash()),
            eq(TOTAL)))
        .thenReturn(PAUSE_BLOCK);
    when(chain.latestFinalizedHash()).thenReturn(PAUSE_BLOCK);
    when(chain.frozen(TOKEN, before.getFirst().wallet(), PAUSE_BLOCK)).thenReturn(true);
    assertThatThrownBy(() -> service.approve(actor, "frozen", id, new Approve(APPROVAL)))
        .isInstanceOf(BusinessException.class);
    assertThat(service.status(id).operations()).hasSize(1);
    when(chain.frozen(TOKEN, before.getFirst().wallet(), PAUSE_BLOCK)).thenReturn(false);
    service.approve(actor, "approved", id, new Approve(APPROVAL));
    UUID burnOperation =
        jdbc.queryForObject(
            "SELECT id FROM broker.chain_operations WHERE business_id=? AND operation_type='REDEMPTION'",
            UUID.class,
            id);
    finalAttempt(burnOperation, "REDEEM", BURN_TX, BURN_BLOCK, 101);
    var logs = new ArrayList<Map<String, Object>>();
    logs.add(
        event(
            TARGET,
            List.of(
                Hash.sha3String("RedemptionCompleted(bytes32,bytes32,uint256)"),
                manifest.workKey(),
                manifest.statementHash()),
            TOTAL,
            0));
    for (var holding : before) {
      logs.add(
          event(
              TOKEN,
              List.of(
                  Hash.sha3String("Transfer(address,address,uint256)"),
                  "0x" + "0".repeat(24) + holding.wallet().substring(2),
                  hex("0", 64)),
              holding.units(),
              logs.size()));
      when(chain.balance(TOKEN, holding.wallet(), BURN_BLOCK)).thenReturn(BigInteger.ZERO);
    }
    var burn = mapper.valueToTree(Map.of("status", "0x1", "blockHash", BURN_BLOCK, "logs", logs));
    when(chain.receipt(BURN_TX)).thenReturn(burn);
    when(chain.isCanonical(burn, BURN_BLOCK)).thenReturn(true);
    when(chain.supply(TOKEN, BURN_BLOCK)).thenReturn(BigInteger.ZERO);
    var brokenSnapshot = mock(SettlementSnapshotRepository.class);
    when(brokenSnapshot.save(any(), any(), any(), anyLong(), anyList(), any()))
        .thenThrow(new org.springframework.dao.DataIntegrityViolationException("test DB failure"));
    var failedWorker =
        new CloseoutWorker(repository, service, chain, brokenSnapshot, transactions, client);
    jdbc.execute(
        (org.springframework.jdbc.core.ConnectionCallback<Void>)
            connection -> {
              var savepoint = connection.setSavepoint();
              try {
                assertThatThrownBy(() -> failedWorker.advance(id))
                    .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
              } finally {
                connection.rollback(savepoint);
                connection.releaseSavepoint(savepoint);
              }
              return null;
            });
    assertThat(repository.holdings(SECURITY)).isEqualTo(before);
    assertThat(repository.operations(id)).hasSize(2);
    worker.advance(id);
    worker.advance(id);
    // then
    assertThat(service.status(id).status()).isEqualTo("COMPLETED");
    assertThat(repository.holdings(SECURITY)).isEmpty();
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.rights_ledger_entries WHERE operation_id=? AND entry_type='BURN'",
                Integer.class,
                burnOperation))
        .isEqualTo(4);
    assertThat(
            jdbc.queryForObject(
                "SELECT lifecycle_status FROM broker.securities WHERE id=?",
                String.class,
                SECURITY))
        .isEqualTo("EXTINGUISHED");
  }

  @Test
  void deniesAnonymousCloseoutRequests() throws Exception {
    // given
    UUID id = UUID.randomUUID();
    // when
    var result = mvc.perform(get("/api/v1/closeouts/{id}/manifest", id));
    // then
    result.andExpect(status().isUnauthorized());
  }

  private void finalAttempt(UUID operation, String step, String hash, String block, int height) {
    jdbc.update("UPDATE broker.chain_operations SET status='RECONCILING' WHERE id=?", operation);
    jdbc.update(
        """
        INSERT INTO broker.chain_attempts(operation_id,step_id,chain_id,signer_address,nonce,tx_hash,submission_status,
            signed_at,receipt_status,block_hash,block_number)
        SELECT operation_id,id,11155111,?,3,?,'FINALIZED',now(),1,?,?
        FROM broker.chain_operation_steps WHERE operation_id=? AND step_type=?
        """,
        hex("9", 40),
        hash,
        block,
        height,
        operation,
        step);
  }

  private static Map<String, Object> event(
      String emitter, List<String> topics, BigInteger quantity, int index) {
    return Map.of(
        "address",
        emitter,
        "topics",
        topics,
        "data",
        "0x" + IssuanceChain.word(quantity),
        "logIndex",
        "0x" + index,
        "transactionHash",
        BURN_TX,
        "blockHash",
        BURN_BLOCK);
  }

  @Test
  void 비활성화한_직원의_종료_조회와_기존_요청_재생을_거부한다() throws Exception {
    // given
    seed();
    long actor = activeStaffId();
    String auth = "Bearer " + tokens.issue(actor, "STAFF").value();
    var request = new Start(0L);
    String startPath = "/api/v1/securities/" + SECURITY + "/closeouts";
    UUID id = service.start(Long.toString(actor), "staff-start", SECURITY, request).closeoutId();
    String detailPath = "/api/v1/closeouts/" + id;

    // when
    mvc.perform(get(detailPath).header("Authorization", auth)).andExpect(status().isOk());
    jdbc.update("UPDATE broker.users SET status='INACTIVE' WHERE id=?", actor);

    // then
    mvc.perform(get(detailPath).header("Authorization", auth))
        .andExpect(status().isForbidden())
        .andExpect(jsonPath("$.code").value("COMMON-003"));
    mvc.perform(get(detailPath + "/manifest").header("Authorization", auth))
        .andExpect(status().isForbidden());
    mvc.perform(
            post(startPath)
                .header("Authorization", auth)
                .header("Idempotency-Key", "staff-start")
                .contentType("application/json")
                .content(mapper.writeValueAsString(request)))
        .andExpect(status().isForbidden());
    mvc.perform(
            post(detailPath + "/owner-approvals")
                .header("Authorization", auth)
                .header("Idempotency-Key", "inactive-approval")
                .contentType("application/json")
                .content(mapper.writeValueAsString(new Approve(APPROVAL))))
        .andExpect(status().isForbidden());
  }

  private long activeStaffId() {
    return jdbc.queryForObject(
        "INSERT INTO broker.users (login_id, role, status) VALUES (?, 'STAFF', 'ACTIVE') RETURNING id",
        Long.class,
        UUID.randomUUID().toString());
  }

  private void seed() throws Exception {
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    jdbc.update(
        "UPDATE broker.securities SET lifecycle_status='ISSUED',trading_status='OPEN' WHERE id=?",
        SECURITY);
    jdbc.update(
        """
        INSERT INTO broker.contract_registrations(security_id,chain_id,contract_type,contract_address,abi_version,status,verified_block_hash,verified_at)
        VALUES (?,11155111,'Token',?,'1','VERIFIED',?,now()), (?,11155111,'FinalRedemption',?,'1','VERIFIED',?,now())
        """,
        SECURITY,
        TOKEN,
        PAUSE_BLOCK,
        SECURITY,
        TARGET,
        PAUSE_BLOCK);
    int[] quantities = {2497, 2503, 2500, 2500};
    for (int i = 0; i < quantities.length; i++) {
      UUID investor =
          jdbc.queryForObject(
              "INSERT INTO broker.investors DEFAULT VALUES RETURNING id", UUID.class);
      UUID account =
          jdbc.queryForObject(
              "INSERT INTO broker.securities_accounts(investor_id,institution_id) VALUES (?,'92000000-0000-4000-8000-000000000004') RETURNING id",
              UUID.class,
              investor);
      jdbc.update(
          "INSERT INTO broker.positions(account_id,security_id,confirmed_quantity) VALUES (?,?,?)",
          account,
          SECURITY,
          quantities[i]);
      jdbc.update(
          "INSERT INTO broker.wallet_bindings(account_id,chain_id,wallet_address,valid_from) VALUES (?,11155111,?,now())",
          account,
          hex(String.valueOf(i + 1), 40));
    }
  }

  private static String hex(String digit, int length) {
    return "0x" + digit.repeat(length);
  }
}
