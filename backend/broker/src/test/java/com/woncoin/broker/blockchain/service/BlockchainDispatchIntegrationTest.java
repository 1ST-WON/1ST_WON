package com.woncoin.broker.blockchain.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.woncoin.broker.blockchain.dto.DispatchRequest;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Call;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Phase;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Role;
import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.common.exception.BusinessException;
import java.nio.file.Files;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

@Transactional
class BlockchainDispatchIntegrationTest extends IntegrationTestSupport {
  @Autowired BlockchainDispatchService dispatch;
  @Autowired JdbcTemplate jdbc;
  static final UUID SECURITY = UUID.fromString("92000000-0000-4000-8000-000000000010");
  static final String TARGET = "0x" + "1".repeat(40);

  private DispatchRequest request(UUID business, Role role, String data) {
    return new DispatchRequest(
        SECURITY,
        "EXECUTION",
        business,
        "0x" + "a".repeat(64),
        List.of(new Call(Phase.TRANSFER, role, null, TARGET, data)));
  }

  @Test
  void replayReturnsOneDurableOperationAndOutboxWithoutReservingNonce() throws Exception {
    // given
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    var command = request(UUID.randomUUID(), Role.OPERATOR, "0x11223344");
    // when
    UUID operation = dispatch.submit(command);
    // then
    assertThat(dispatch.submit(command)).isEqualTo(operation);
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.integration_outboxes WHERE aggregate_id = ?",
                Long.class,
                operation.toString()))
        .isEqualTo(1L);
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.chain_attempts WHERE operation_id = ?",
                Long.class,
                operation))
        .isZero();
    assertThatThrownBy(
            () -> dispatch.submit(request(command.businessId(), Role.OPERATOR, "0x11223355")))
        .isInstanceOf(BusinessException.class);
  }

  @Test
  void investorCannotRequestOperatorTransfer() {
    // given
    var command = request(UUID.randomUUID(), Role.INVESTOR, "0x11223344");
    // when
    // then
    assertThatThrownBy(() -> dispatch.submit(command)).isInstanceOf(BusinessException.class);
  }

  @Test
  @Transactional(propagation = org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
  void concurrentRequestsCommitOneOperation() throws Exception {
    // given
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    UUID business = UUID.randomUUID();
    var original = request(business, Role.OPERATOR, "0x11223344");
    String key = org.web3j.crypto.Hash.sha3String(business.toString());
    var command =
        new DispatchRequest(SECURITY, original.operationType(), business, key, original.calls());
    var start = new java.util.concurrent.CyclicBarrier(2);
    java.util.concurrent.Callable<UUID> submit =
        () -> {
          start.await(5, java.util.concurrent.TimeUnit.SECONDS);
          return dispatch.submit(command);
        };
    // when
    try (var pool = java.util.concurrent.Executors.newFixedThreadPool(2)) {
      var first = pool.submit(submit);
      var second = pool.submit(submit);
      var id = first.get(10, java.util.concurrent.TimeUnit.SECONDS);
      // then
      assertThat(second.get(10, java.util.concurrent.TimeUnit.SECONDS)).isEqualTo(id);
      assertThat(
              jdbc.queryForObject(
                  "SELECT count(*) FROM broker.integration_outboxes WHERE aggregate_id=?",
                  Long.class,
                  id.toString()))
          .isEqualTo(1L);
    } finally {
      ADMIN_JDBC.update(
          "DELETE FROM broker.integration_outboxes WHERE aggregate_id IN (SELECT id::text FROM broker.chain_operations WHERE business_id=?)",
          business);
      ADMIN_JDBC.update(
          "DELETE FROM broker.chain_operation_steps WHERE operation_id IN (SELECT id FROM broker.chain_operations WHERE business_id=?)",
          business);
      ADMIN_JDBC.update("DELETE FROM broker.chain_operations WHERE business_id=?", business);
    }
  }
}
