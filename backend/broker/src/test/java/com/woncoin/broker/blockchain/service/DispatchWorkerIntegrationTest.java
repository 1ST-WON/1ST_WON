package com.woncoin.broker.blockchain.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

import com.woncoin.broker.blockchain.dto.DispatchRequest;
import com.woncoin.broker.blockchain.service.SettlementDispatchPreflight.CurrentSettlementState;
import com.woncoin.broker.blockchain.service.SettlementOperations.ReservedExecution;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.Binding;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.CurrentState;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.Eligibility;
import com.woncoin.broker.blockchain.service.SettlementSigningGuard.ExpectedSettlement;
import com.woncoin.broker.blockchain.service.TransferApprovalOperations.ApprovalOrder;
import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.common.exception.BusinessException;
import java.math.BigInteger;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.web3j.crypto.*;
import org.web3j.utils.Numeric;
import tools.jackson.databind.ObjectMapper;

@Transactional
class DispatchWorkerIntegrationTest extends IntegrationTestSupport {
  @Autowired BlockchainDispatchService dispatch;
  @Autowired JdbcTemplate jdbc;
  @Autowired JdbcClient query;
  @Autowired ObjectMapper mapper;
  @Autowired TransactionTemplate db;
  @Autowired SettlementDispatchPreflight settlementPreflight;
  @Autowired TradeDispatchAdapter trades;

  @Test
  void 매도_승인은_투자자_매핑으로_공통_전송에_등록한다() throws Exception {
    // given
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    UUID security = UUID.fromString("92000000-0000-4000-8000-000000000010");
    var seller = new Binding(UUID.randomUUID(), "0x" + "1".repeat(40));
    String token = "0x" + "2".repeat(40);
    String settlement = "0x" + "3".repeat(40);
    var order =
        new ApprovalOrder(
            UUID.randomUUID(), security, 11_155_111, seller, token, settlement, BigInteger.ONE);

    // when
    UUID id = trades.requestSellerApproval(order, BigInteger.ONE);
    UUID duplicate = trades.requestSellerApproval(order, BigInteger.ONE);
    String payload =
        jdbc.queryForObject(
            "SELECT payload FROM broker.integration_outboxes WHERE aggregate_id=?",
            String.class,
            id.toString());
    var call = mapper.readValue(payload, DispatchRequest.class).calls().getFirst();

    // then
    assertThat(duplicate).isEqualTo(id);
    assertThat(call.role()).isEqualTo(DispatchRequest.Role.INVESTOR);
    assertThat(call.phase()).isEqualTo(DispatchRequest.Phase.APPROVE_ALLOWANCE);
    assertThat(call.walletBindingId()).isEqualTo(seller.id());
    assertThat(call.target()).isEqualTo(token);
    assertThat(call.data())
        .isEqualTo("0x095ea7b3" + "0".repeat(24) + settlement.substring(2) + "0".repeat(63) + "1");
  }

  @ParameterizedTest
  @ValueSource(booleans = {true, false})
  void 같은_체결을_재사용하고_검증할_수_없는_이전은_서명하지_않는다(boolean stateAvailable) throws Exception {
    // given
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    UUID security = UUID.fromString("92000000-0000-4000-8000-000000000010");
    var execution =
        new ReservedExecution(
            UUID.randomUUID(),
            "trade",
            security,
            UUID.randomUUID(),
            UUID.randomUUID(),
            BigInteger.ONE);
    var seller = new Binding(UUID.randomUUID(), "0x" + "1".repeat(40));
    var buyer = new Binding(UUID.randomUUID(), "0x" + "2".repeat(40));
    String operator = "0x" + "3".repeat(40);
    String token = "0x" + "4".repeat(40);
    String settlement = "0x" + "5".repeat(40);
    String block = "0x" + "6".repeat(64);
    var expected =
        new ExpectedSettlement(operator, token, settlement, seller, buyer, BigInteger.ONE);
    var replacement = new Binding(UUID.randomUUID(), seller.address());
    CurrentSettlementState state =
        (executionId, securityId, original) ->
            new CurrentState(
                token,
                settlement,
                new Eligibility(replacement, block, true, false),
                new Eligibility(buyer, block, true, false),
                true,
                BigInteger.ONE);
    var factory = new StaticListableBeanFactory();
    if (stateAvailable) {
      factory.addBean("currentSettlementState", state);
    }
    var preflight =
        new SettlementDispatchPreflight(
            new SettlementSigningGuard(), factory.getBeanProvider(CurrentSettlementState.class));
    var signer = mock(DispatchSigner.class);
    var rpc = mock(SepoliaRpc.class);
    var worker = new DispatchWorker(jdbc, db, mapper, signer, rpc, preflight);
    when(signer.sender(any())).thenReturn(operator);

    // when
    var pending = trades.registerOnce(execution, expected);
    var duplicate = trades.registerOnce(execution, expected);
    worker.poll();

    // then
    assertThat(duplicate).isEqualTo(pending);
    assertThat(
            jdbc.queryForObject(
                "SELECT status FROM broker.chain_operations WHERE id=?",
                String.class,
                pending.operationId()))
        .isEqualTo(stateAvailable ? "ON_HOLD" : "PENDING");
    verify(signer, never()).sign(any(), any());
    verify(rpc, never()).rpc(eq("eth_sendRawTransaction"), any());
  }

  @ParameterizedTest
  @ValueSource(booleans = {true, false})
  void lostReplyTracksPersistedSignatureAndWaitsForFinality(boolean success, @TempDir Path dir)
      throws Exception {
    // given
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    var key = Keys.createEcKeyPair();
    String password = UUID.randomUUID().toString();
    String path = WalletUtils.generateWalletFile(password, key, dir.toFile(), false);
    String sender = Credentials.create(key).getAddress();
    var env =
        new MockEnvironment()
            .withProperty("BLOCKCHAIN_OPERATOR_ADDRESS", sender)
            .withProperty("BLOCKCHAIN_OWNER_ADDRESS", "0x" + "8".repeat(40))
            .withProperty("BLOCKCHAIN_OPERATOR_KEYSTORE_PATH", dir.resolve(path).toString())
            .withProperty("BLOCKCHAIN_OPERATOR_KEYSTORE_PASSWORD", password);
    var rpc = mock(SepoliaRpc.class);
    var worker =
        new DispatchWorker(
            jdbc, db, mapper, new DispatchSigner(env, query, rpc), rpc, settlementPreflight);
    UUID security = UUID.fromString("92000000-0000-4000-8000-000000000010");
    String target = "0x" + "1".repeat(40);
    String block = "0x" + "2".repeat(64);
    jdbc.update(
        """
        INSERT INTO broker.contract_registrations(security_id,chain_id,contract_type,contract_address,abi_version,status,verified_block_hash,verified_at)
        VALUES (?,11155111,'FinalRedemption',?,'1','VERIFIED',?,now())
        """,
        security,
        target,
        block);
    var call =
        new DispatchRequest.Call(
            DispatchRequest.Phase.PAUSE,
            DispatchRequest.Role.OPERATOR,
            null,
            target,
            Hash.sha3String("pauseTransfers()").substring(0, 10));
    UUID id =
        dispatch.submit(
            new DispatchRequest(
                security, "REDEMPTION", UUID.randomUUID(), "0x" + "b".repeat(64), List.of(call)));
    when(rpc.rpc(eq("eth_getTransactionCount"), eq(sender), eq("pending")))
        .thenReturn(mapper.readTree("\"0x3\""));
    when(rpc.rpc("eth_gasPrice")).thenReturn(mapper.readTree("\"0x1\""));
    when(rpc.rpc(eq("eth_estimateGas"), any(java.util.Map.class)))
        .thenReturn(mapper.readTree("\"0xffff\""));
    when(rpc.quantity(any())).thenCallRealMethod();
    // when
    worker.poll();
    String raw =
        jdbc.queryForObject(
            "SELECT e.signed_transaction FROM broker.chain_dispatch_envelopes e JOIN broker.chain_attempts a ON a.id=e.attempt_id WHERE a.operation_id=?",
            String.class,
            id);
    String hash = Numeric.toHexString(Hash.sha3(Numeric.hexStringToByteArray(raw)));
    var signed = (SignedRawTransaction) TransactionDecoder.decode(raw);
    assertThat(signed.getFrom()).isEqualToIgnoringCase(sender);
    assertThat(signed.getNonce()).isEqualTo(BigInteger.valueOf(3));
    assertThat(signed.getChainId()).isEqualTo(11155111L);
    when(rpc.rpc("eth_getTransactionReceipt", hash)).thenReturn(mapper.readTree("null"));
    when(rpc.rpc("eth_getTransactionByHash", hash))
        .thenReturn(mapper.readTree("null"), mapper.readTree("{}"));
    when(rpc.rpc("eth_sendRawTransaction", raw))
        .thenThrow(
            new BusinessException(
                com.woncoin.broker.blockchain.BlockchainQueryErrorCode.RPC_UNAVAILABLE));
    dispatch.submit(
        new DispatchRequest(
            security, "REDEMPTION", UUID.randomUUID(), "0x" + "c".repeat(64), List.of(call)));
    worker.poll();
    assertThat(state(id)).isEqualTo("UNKNOWN");
    worker.poll();
    assertThat(state(id)).isEqualTo("SUBMITTED");
    verify(rpc, times(1)).rpc("eth_getTransactionCount", sender, "pending");
    verify(rpc, times(1)).rpc("eth_sendRawTransaction", raw);
    when(rpc.rpc("eth_getTransactionReceipt", hash))
        .thenReturn(
            mapper.readTree(
                "{\"transactionHash\":\""
                    + hash
                    + "\",\"blockHash\":\""
                    + block
                    + "\",\"blockNumber\":\"0xa\",\"status\":\""
                    + (success ? "0x1" : "0x0")
                    + "\"}"));
    when(rpc.finalizedBlockNumber(block))
        .thenThrow(
            new BusinessException(
                com.woncoin.broker.blockchain.BlockchainQueryErrorCode.BLOCK_NOT_FINALIZED))
        .thenReturn(BigInteger.TEN);
    worker.poll();
    assertThat(state(id)).isEqualTo("MINED");
    when(rpc.rpc("eth_getTransactionCount", sender, "pending"))
        .thenReturn(mapper.readTree("\"0x4\""));
    worker.poll();
    // then
    assertThat(state(id)).isEqualTo(success ? "FINALIZED" : "REVERTED");
    assertThat(
            jdbc.queryForObject(
                "SELECT status FROM broker.chain_operations WHERE id=?", String.class, id))
        .isEqualTo(success ? "RECONCILING" : "FAILED");
  }

  private String state(UUID id) {
    return jdbc.queryForObject(
        "SELECT submission_status FROM broker.chain_attempts WHERE operation_id=?",
        String.class,
        id);
  }
}
