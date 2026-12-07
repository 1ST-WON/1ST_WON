package com.woncoin.broker.blockchain.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.woncoin.broker.global.support.IntegrationTestSupport;
import com.woncoin.common.security.JwtTokenProvider;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.web3j.crypto.Credentials;
import org.web3j.crypto.Keys;
import org.web3j.crypto.WalletUtils;

class InvestorSetupIntegrationTest extends IntegrationTestSupport {

  private static final String PROPERTIES = "investor-setup-test";
  private static final String PASSED =
      """
      {"verificationType":"IDENTITY","outcome":"VERIFIED"}
      """;

  @Autowired private MockMvc mvc;
  @Autowired private JdbcTemplate jdbc;
  @Autowired private JwtTokenProvider tokens;
  @Autowired private ConfigurableEnvironment environment;

  private final Map<String, Object> settings = new HashMap<>();
  private long operator;
  private long staff;
  private UUID investor;
  private UUID account;

  @BeforeEach
  void prepare() {
    operator = addStaff("wallet-binding-operator");
    staff = addStaff("verification-staff");
    investor =
        jdbc.queryForObject("INSERT INTO broker.investors DEFAULT VALUES RETURNING id", UUID.class);
    account = addAccount(investor);
    settings.put("BROKER_WALLET_BINDING_OPERATOR_IDS", Long.toString(operator));
    settings.put("BLOCKCHAIN_CHAIN_ID", "11155111");
    environment.getPropertySources().addFirst(new MapPropertySource(PROPERTIES, settings));
  }

  @AfterEach
  void removeConfiguration() {
    environment.getPropertySources().remove(PROPERTIES);
  }

  @Test
  void 직원이_검증_결과를_기록하고_중복_요청에서_같은_결과를_받는다() throws Exception {
    // given
    String url = "/api/v1/investors/" + investor + "/verifications";
    String accounts = "/api/v1/investor-onboarding/accounts";
    String operatorToken = "Bearer " + tokens.issue(operator, "STAFF").value();
    mvc.perform(get(accounts)).andExpect(status().isUnauthorized());
    mvc.perform(get(accounts + "/{id}", account).header(HttpHeaders.AUTHORIZATION, operatorToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.stage").value("VERIFICATION_REQUIRED"))
        .andExpect(jsonPath("$._links.bindWallet").doesNotExist());
    // when
    String first =
        submit(url, staff, "verify-once", PASSED)
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.status").value("VERIFIED"))
            .andReturn()
            .getResponse()
            .getContentAsString();
    String replay =
        submit(url, staff, "verify-once", PASSED)
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    var changed = submit(url, staff, "verify-once", PASSED.replace("VERIFIED", "REJECTED"));
    // then
    assertThat(replay).isEqualTo(first);
    changed.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("COMMON-006"));
    mvc.perform(
            get(accounts)
                .param("stage", "WALLET_REQUIRED")
                .param("size", "100")
                .header(HttpHeaders.AUTHORIZATION, operatorToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[?(@.accountId == '" + account + "')]").isNotEmpty());
    mvc.perform(get(accounts + "/{id}", account).header(HttpHeaders.AUTHORIZATION, operatorToken))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.verificationStatus").value("VERIFIED"))
        .andExpect(jsonPath("$._links.bindWallet").exists());
    assertThat(
            jdbc.queryForList(
                "SELECT verified_by FROM broker.investor_verifications WHERE investor_id = ?",
                Long.class,
                investor))
        .containsExactly(staff);
  }

  @Test
  void 요청값이나_투자자를_확인할_수_없으면_검증_기록을_만들지_않는다() throws Exception {
    // given
    String url = "/api/v1/investors/" + investor + "/verifications";
    String expired =
        """
        {"verificationType":"IDENTITY","outcome":"VERIFIED","expiresAt":"2000-01-01T00:00:00Z"}
        """;
    // when
    var badOutcome = submit(url, staff, "bad-outcome", PASSED.replace("VERIFIED", "EXPIRED"));
    var badExpiry = submit(url, staff, "bad-expiry", expired);
    var missing =
        submit(
            "/api/v1/investors/" + UUID.randomUUID() + "/verifications", staff, "missing", PASSED);
    // then
    badOutcome.andExpect(status().isBadRequest());
    badExpiry.andExpect(status().isBadRequest());
    missing.andExpect(status().isNotFound());
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.investor_verifications WHERE investor_id = ?",
                Long.class,
                investor))
        .isZero();
  }

  @Test
  void 지정된_운영자만_데모_주소를_매핑할_수_있다() throws Exception {
    // given
    String url = bindingPath(account);
    String request = walletRequest("0x" + "1".repeat(40));
    // when
    var anonymous = mvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content(request));
    var unlisted = submit(url, staff, "staff", request);
    jdbc.update("UPDATE broker.users SET status = 'INACTIVE' WHERE id = ?", operator);
    var inactive = submit(url, operator, "inactive", request);
    // then
    anonymous.andExpect(status().isUnauthorized());
    unlisted.andExpect(status().isForbidden());
    inactive.andExpect(status().isForbidden());
  }

  @Test
  void 키스토어_주소가_일치하면_매핑하고_활성_주소의_중복을_막는다(@TempDir Path dir) throws Exception {
    // given
    var key = Keys.createEcKeyPair();
    String address = Credentials.create(key).getAddress();
    String testPassword = "integration-test-password";
    Path keystore =
        dir.resolve(WalletUtils.generateWalletFile(testPassword, key, dir.toFile(), false));
    UUID otherInvestor =
        jdbc.queryForObject("INSERT INTO broker.investors DEFAULT VALUES RETURNING id", UUID.class);
    UUID otherAccount = addAccount(otherInvestor);
    configureWallet(account, keystore, testPassword);
    configureWallet(otherAccount, keystore, testPassword);
    // when
    String first =
        submit(bindingPath(account), operator, "bind", walletRequest(address))
            .andExpect(status().isAccepted())
            .andExpect(jsonPath("$.status").value("ACTIVE"))
            .andReturn()
            .getResponse()
            .getContentAsString();
    String replay =
        submit(bindingPath(account), operator, "bind", walletRequest(address))
            .andExpect(status().isAccepted())
            .andReturn()
            .getResponse()
            .getContentAsString();
    var duplicateAccount =
        submit(bindingPath(account), operator, "new-key", walletRequest(address));
    var duplicateAddress =
        submit(bindingPath(otherAccount), operator, "other-account", walletRequest(address));
    // then
    assertThat(replay).isEqualTo(first);
    duplicateAccount.andExpect(status().isConflict());
    duplicateAddress.andExpect(status().isConflict());
    assertThat(
            jdbc.queryForList(
                "SELECT account_id FROM broker.wallet_bindings WHERE wallet_address = ?",
                UUID.class,
                address))
        .containsExactly(account);
  }

  @Test
  void 유효하지_않은_체인과_없는_계좌에는_매핑하지_않는다() throws Exception {
    // given
    String request = walletRequest("0x" + "1".repeat(40));
    // when
    var fraction =
        submit(
            bindingPath(account), operator, "fraction", request.replace("11155111", "11155111.5"));
    var wrongChain =
        submit(bindingPath(account), operator, "wrong-chain", request.replace("11155111", "1"));
    var missing = submit(bindingPath(UUID.randomUUID()), operator, "missing-account", request);
    // then
    fraction.andExpect(status().isBadRequest());
    wrongChain.andExpect(status().isBadRequest());
    missing.andExpect(status().isNotFound());
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.wallet_bindings WHERE account_id = ?",
                Long.class,
                account))
        .isZero();
  }

  @Test
  void 키스토어가_없거나_주소가_다르면_매핑을_저장하지_않는다(@TempDir Path dir) throws Exception {
    // given
    String request = walletRequest("0x" + "1".repeat(40));
    var key = Keys.createEcKeyPair();
    String testPassword = "integration-test-password";
    Path keystore =
        dir.resolve(WalletUtils.generateWalletFile(testPassword, key, dir.toFile(), false));
    // when
    var unconfigured = submit(bindingPath(account), operator, "missing-keystore", request);
    configureWallet(account, keystore, testPassword);
    var mismatch = submit(bindingPath(account), operator, "mismatch", request);
    // then
    unconfigured.andExpect(status().isServiceUnavailable());
    mismatch
        .andExpect(status().isUnprocessableContent())
        .andExpect(jsonPath("$.code").value("IDENTITY-005"));
    assertThat(
            jdbc.queryForObject(
                "SELECT count(*) FROM broker.wallet_bindings WHERE account_id = ?",
                Long.class,
                account))
        .isZero();
  }

  private long addStaff(String loginId) {
    return jdbc.queryForObject(
        "INSERT INTO broker.users (login_id, role, status) VALUES (?, 'STAFF', 'ACTIVE') RETURNING id",
        Long.class,
        loginId);
  }

  private UUID addAccount(UUID accountOwner) {
    return jdbc.queryForObject(
        """
        WITH institution AS (
          INSERT INTO broker.institutions (institution_code) VALUES (gen_random_uuid()::text) RETURNING id
        )
        INSERT INTO broker.securities_accounts (investor_id, institution_id, status)
          SELECT ?, id, 'ACTIVE' FROM institution RETURNING id
        """,
        UUID.class,
        accountOwner);
  }

  private void configureWallet(UUID accountId, Path keystore, String password) {
    String prefix =
        "BLOCKCHAIN_DEMO_ACCOUNT_"
            + accountId.toString().replace('-', '_').toUpperCase(Locale.ROOT);
    settings.put(prefix + "_KEYSTORE_PATH", keystore.toString());
    settings.put(prefix + "_KEYSTORE_PASSWORD", password);
  }

  private ResultActions submit(String url, long actor, String key, String request)
      throws Exception {
    return mvc.perform(
        post(url)
            .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokens.issue(actor, "STAFF").value())
            .header("Idempotency-Key", key)
            .contentType(MediaType.APPLICATION_JSON)
            .content(request));
  }

  private static String bindingPath(UUID accountId) {
    return "/api/v1/accounts/" + accountId + "/wallet-bindings";
  }

  private static String walletRequest(String address) {
    return """
    {"chainId":11155111,"walletAddress":"%s"}
    """
        .formatted(address);
  }
}
