package com.woncoin.broker.blockchain.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.mockito.BDDMockito.given;

import com.woncoin.broker.blockchain.dto.DispatchRequest;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Call;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Phase;
import com.woncoin.broker.blockchain.dto.DispatchRequest.Role;
import com.woncoin.broker.blockchain.repository.ChainControlRepository;
import com.woncoin.broker.blockchain.repository.SecurityControlsRepository;
import com.woncoin.broker.blockchain.repository.SecurityControlsRepository.OperationType;
import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.common.exception.BusinessException;
import java.math.BigInteger;
import java.nio.file.Files;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;
import org.web3j.abi.datatypes.Address;
import org.web3j.crypto.Hash;
import tools.jackson.databind.ObjectMapper;

@Transactional
class ChainControlsIntegrationTest extends IntegrationTestSupport {

  private static final UUID SECURITY = UUID.fromString("92000000-0000-4000-8000-000000000010");
  private static final UUID ACCOUNT = UUID.fromString("92000000-0000-4000-8000-000000000006");
  private static final long CHAIN = 11155111;
  private static final String BLOCK = "0x" + "a".repeat(64);
  private static final String TOKEN = "0x" + "1".repeat(40);
  private static final String REGISTRY = "0x" + "2".repeat(40);
  private static final String WALLET = "0x" + "3".repeat(40);
  private static final String OPERATOR = "0x" + "4".repeat(40);
  private static final String IDENTITY = "0x" + "5".repeat(40);
  private static final String ISSUER = "0x" + "6".repeat(40);
  private static final String REDEMPTION = "0x" + "7".repeat(40);
  private static final String CONTROL = "0x" + "8".repeat(40);

  @Autowired private ChainControls controls;
  @Autowired private ControlReconciliation reconciliation;
  @Autowired private ObjectMapper mapper;
  @Autowired private ChainControlRepository repository;
  @Autowired private SecurityControlsRepository registrations;
  @Autowired private JdbcTemplate jdbc;
  @MockitoBean private ControlChain chain;
  @MockitoBean private SepoliaRpc rpc;

  @BeforeEach
  void seed() throws Exception {
    jdbc.execute(Files.readString(localSeedDir().resolve("broker_demo.sql")));
    jdbc.update("UPDATE broker.securities_accounts SET status='ACTIVE' WHERE id=?", ACCOUNT);
    jdbc.update(
        """
        INSERT INTO broker.wallet_bindings(account_id,chain_id,wallet_address,valid_from)
        VALUES (?,?,?,now())
        """,
        ACCOUNT,
        CHAIN,
        WALLET);
    for (var spec :
        new String[][] {
          {"TOKEN", TOKEN}, {"IDENTITY_REGISTRY", REGISTRY}, {"FINAL_REDEMPTION", REDEMPTION}
        }) {
      jdbc.update(
          """
          INSERT INTO broker.contract_registrations
          (security_id,chain_id,contract_type,contract_address,abi_version,status,verified_at,verified_block_hash)
          VALUES (?,?,?,?,'test','VERIFIED',now(),?)
          """,
          SECURITY,
          CHAIN,
          spec[0],
          spec[1],
          BLOCK);
    }
    given(rpc.chainId()).willReturn(CHAIN);
    given(chain.block(null)).willReturn(BLOCK);
  }

  @Test
  void 자격과_제한을_지정한_블록에서_함께_확인한다() {
    // given
    var address = new Address(WALLET);
    given(chain.block(BLOCK)).willReturn(BLOCK);
    given(chain.flag(REGISTRY, BLOCK, "isVerified", address)).willReturn(true);
    given(chain.flag(TOKEN, BLOCK, "isFrozen", address)).willReturn(true);
    given(chain.flag(TOKEN, BLOCK, "paused")).willReturn(true);
    given(chain.number(TOKEN, BLOCK, "getFrozenTokens", address)).willReturn(BigInteger.TEN);
    // when
    var eligibility = controls.eligibility(SECURITY, ACCOUNT, BLOCK);
    // then
    assertThat(eligibility).isEqualTo(new ChainControls.Eligibility(true, true, "10", true, BLOCK));
  }

  @Test
  void 유효한_클레임은_한번만_등록_작업으로_접수한다() {
    // given
    UUID verification =
        jdbc.queryForObject(
            """
            INSERT INTO broker.investor_verifications(investor_id,verification_type,status,verified_at)
            SELECT investor_id,'IDENTITY','VERIFIED',now() FROM broker.securities_accounts WHERE id=?
            RETURNING id
            """,
            UUID.class,
            ACCOUNT);
    given(chain.operator()).willReturn(OPERATOR);
    given(chain.flag(REGISTRY, BLOCK, "isAgent", new Address(OPERATOR))).willReturn(true);
    given(chain.address(REGISTRY, BLOCK, "identity", new Address(WALLET)))
        .willReturn(ControlChain.ZERO);
    given(chain.identity(REGISTRY, WALLET, BLOCK))
        .willReturn(new ControlChain.PreparedIdentity(IDENTITY, ISSUER));
    // when
    var first = controls.registerIdentity(SECURITY, ACCOUNT, verification);
    var repeated = controls.registerIdentity(SECURITY, ACCOUNT, verification);
    // then
    assertThat(repeated).isEqualTo(first);
    assertThat(first.status()).isEqualTo("PENDING");
    assertThat(
            jdbc.queryForObject(
                """
                SELECT count(*) FROM broker.integration_outboxes WHERE event_type='CHAIN_DISPATCH' AND aggregate_id=?
                """,
                Long.class,
                first.operationId().toString()))
        .isEqualTo(1);
    assertThat(
            jdbc.queryForObject(
                """
                SELECT identity_address FROM broker.identity_registrations WHERE security_id=?
                """,
                String.class,
                SECURITY))
        .isEqualTo(IDENTITY);
  }

  @Test
  void 동결과_정지_작업을_구분하고_정지_중_중복_접수를_막는다() {
    // given
    jdbc.update(
        """
        UPDATE broker.securities SET lifecycle_status='ISSUED',trading_status='SUSPENDED' WHERE id=?
        """,
        SECURITY);
    long actor =
        jdbc.queryForObject(
            """
            INSERT INTO broker.users(login_id,role,status) VALUES ('bc-control','STAFF','ACTIVE') RETURNING id
            """,
            Long.class);
    given(chain.controls(SECURITY, TOKEN, REDEMPTION, BLOCK)).willReturn(CONTROL);
    given(chain.number(TOKEN, BLOCK, "totalSupply")).willReturn(BigInteger.TEN);
    UUID restriction = UUID.randomUUID();
    UUID freezeOperation =
        registrations.createHeldOperation(
            SECURITY, CHAIN, restriction, OperationType.TRANSFER_RESTRICTION, BLOCK, BLOCK);
    repository.addRestriction(
        restriction,
        SECURITY,
        ACCOUNT,
        freezeOperation,
        "FREEZE_PARTIAL",
        BigInteger.ONE,
        actor,
        "점검");
    UUID suspension = UUID.randomUUID();
    UUID stopOperation =
        registrations.createHeldOperation(
            SECURITY,
            CHAIN,
            suspension,
            OperationType.TRADING_SUSPENSION,
            "0x" + "1".repeat(64),
            BLOCK);
    registrations.createTradingAction(suspension, SECURITY, stopOperation, actor, "점검", "SUSPEND");
    // when
    var frozen = controls.executeRestriction(restriction);
    var stopped = controls.executeTradingControl(suspension);
    var repeat = controls.executeTradingControl(suspension);
    // then
    assertThat(stopped).isEqualTo(repeat);
    assertThat(repository.work(frozen.operationId(), false).orElseThrow().status())
        .isEqualTo("PENDING");
    assertThat(
            jdbc.queryForObject(
                "SELECT phase FROM broker.chain_operations WHERE id=?",
                String.class,
                stopped.operationId()))
        .isEqualTo("SUSPEND_TRADING");
    assertThatThrownBy(() -> controls.eligibility(SECURITY, ACCOUNT, "bad"))
        .isInstanceOf(BusinessException.class)
        .hasMessage("COMMON-001");
  }

  @Test
  void 확정된_거래_재개_이벤트를_확인한_뒤에만_주문을_연다() {
    // given
    jdbc.update(
        """
        UPDATE broker.securities SET lifecycle_status='ISSUED',trading_status='SUSPENDED' WHERE id=?
        """,
        SECURITY);
    long actor =
        jdbc.queryForObject(
            """
            INSERT INTO broker.users(login_id,role,status) VALUES ('bc-resume','STAFF','ACTIVE') RETURNING id
            """,
            Long.class);
    given(chain.controls(SECURITY, TOKEN, REDEMPTION, BLOCK)).willReturn(CONTROL);
    given(chain.number(TOKEN, BLOCK, "totalSupply")).willReturn(BigInteger.TEN);
    given(chain.flag(TOKEN, BLOCK, "paused")).willReturn(true);
    given(chain.flag(CONTROL, BLOCK, "suspended")).willReturn(true);
    UUID action = UUID.randomUUID();
    UUID operation =
        registrations.createHeldOperation(
            SECURITY, CHAIN, action, OperationType.TRADING_RESUMPTION, BLOCK, BLOCK);
    registrations.createTradingAction(action, SECURITY, operation, actor, "재개", "RESUME");
    controls.executeTradingControl(action);
    String tx = "0x" + "b".repeat(64);
    String confirmation = "0x" + "c".repeat(64);
    given(chain.address(CONTROL, confirmation, "token")).willReturn(TOKEN);
    var receipt =
        mapper.readTree(
            """
            {"transactionHash":"%s","blockHash":"%s","to":"%s","status":"0x1",
             "logs":[{"address":"%s","logIndex":"0x0","topics":["%s","%s"],"data":"0x%s"}]}
            """
                .formatted(
                    tx,
                    confirmation,
                    CONTROL,
                    CONTROL,
                    Hash.sha3String("TradingChanged(bytes32,bool)"),
                    BLOCK,
                    "0".repeat(64)));
    given(rpc.rpc("eth_getTransactionReceipt", tx)).willReturn(receipt);
    given(rpc.quantity(receipt.path("logs").path(0).path("logIndex"))).willReturn(BigInteger.ZERO);
    given(rpc.quantity(receipt.path("status"))).willReturn(BigInteger.ONE);
    // when
    reconciliation.settle(operation);
    assertThat(tradingStatus()).isEqualTo("SUSPENDED");
    jdbc.update(
        """
        INSERT INTO broker.chain_attempts(operation_id,chain_id,step_id,signer_address,nonce,
          tx_hash,submission_status,signed_at,receipt_status,block_number,block_hash,finalized_at)
        SELECT operation_id,11155111,id,?,1,?,'FINALIZED',now(),1,100,?,now()
        FROM broker.chain_operation_steps WHERE operation_id=?
        """,
        OPERATOR,
        tx,
        confirmation,
        operation);
    jdbc.update("UPDATE broker.chain_operations SET status='RECONCILING' WHERE id=?", operation);
    reconciliation.settle(operation);
    // then
    assertThat(tradingStatus()).isEqualTo("OPEN");
    assertThat(repository.work(operation, false).orElseThrow().status()).isEqualTo("COMPLETED");
    assertThat(
            jdbc.queryForObject(
                "SELECT status FROM broker.chain_events WHERE tx_hash=?", String.class, tx))
        .isEqualTo("FINALIZED");
  }

  private String tradingStatus() {
    return jdbc.queryForObject(
        "SELECT trading_status FROM broker.securities WHERE id=?", String.class, SECURITY);
  }

  @Test
  void 업무에_연결되지_않은_전송은_서명_검증에서_거절한다() {
    // given
    var call = new Call(Phase.REGISTER, Role.OPERATOR, null, REGISTRY, "0x12345678");
    var request =
        new DispatchRequest(
            SECURITY, "IDENTITY_REGISTRATION", UUID.randomUUID(), BLOCK, List.of(call));
    // when
    var failure = catchThrowable(() -> controls.verifyBeforeSigning(request, call));
    // then
    assertThat(failure).isInstanceOf(BusinessException.class).hasMessage("COMMON-007");
  }

  @Test
  void 대사에_필요한_전송_정보가_없으면_작업을_확정하지_않는다() {
    // given
    UUID operation =
        registrations.createHeldOperation(
            SECURITY, CHAIN, UUID.randomUUID(), OperationType.TRADING_RESUMPTION, BLOCK, BLOCK);
    jdbc.update("UPDATE broker.chain_operations SET status='RECONCILING' WHERE id=?", operation);
    // when
    var failure = catchThrowable(() -> reconciliation.settle(operation));
    // then
    assertThat(failure).isInstanceOf(BusinessException.class).hasMessage("COMMON-999");
    assertThat(repository.work(operation, false).orElseThrow().status()).isEqualTo("RECONCILING");
  }
}
