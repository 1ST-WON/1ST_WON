package com.woncoin.broker.blockchain.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertThrowsExactly;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.verifyNoInteractions;

import com.woncoin.broker.blockchain.dto.DispatchRequest;
import java.math.BigInteger;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.Locale;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.env.MockEnvironment;
import org.web3j.crypto.Credentials;
import org.web3j.crypto.Keys;
import org.web3j.crypto.RawTransaction;
import org.web3j.crypto.SignedRawTransaction;
import org.web3j.crypto.TransactionDecoder;
import org.web3j.crypto.TransactionEncoder;
import org.web3j.crypto.WalletUtils;
import org.web3j.utils.Numeric;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.core.json.JsonFactory;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

class OperatorOfflineSigningSmokeTest {
  private static final long SEPOLIA_CHAIN_ID = 11155111L;
  private static final String OWNER_ADDRESS = "0x" + "a".repeat(40);
  private static final String OTHER_ADDRESS = "0x" + "2".repeat(40);
  private static final String TEST_RECIPIENT = "0x" + "3".repeat(40);
  private static final String FIXTURE_PASSWORD = "offline-signing-fixture-password";
  private static final String INVALID_KEYSTORE_JSON = "Operator Keystore JSON is invalid";
  private static final String INVALID_KEYSTORE_ADDRESS =
      "Operator Keystore must contain a valid public address";
  private static final String OWNER_KEYSTORE = "Owner Keystore cannot be used for Operator signing";
  private static final String ADDRESS_MISMATCH =
      "Keystore public address must match the configured Operator";
  private static final JsonMapper KEYSTORE_JSON =
      JsonMapper.builder(
              JsonFactory.builder().enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION).build())
          .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
          .build();
  private static final DispatchRequest.Call OPERATOR_CALL =
      new DispatchRequest.Call(
          DispatchRequest.Phase.UNPAUSE, DispatchRequest.Role.OPERATOR, null, TEST_RECIPIENT, "0x");

  @Test
  @EnabledIfEnvironmentVariable(
      named = "WON_OPERATOR_OFFLINE_SIGNING_SMOKE_ENABLED",
      matches = "true")
  void signsOfflineWithOperatorV3Keystore() {
    var path = readableKeystorePath(requiredEnvironment("BLOCKCHAIN_OPERATOR_KEYSTORE_PATH"));
    assertOfflineSignature(
        path,
        requiredEnvironment("BLOCKCHAIN_OPERATOR_KEYSTORE_PASSWORD"),
        requiredEnvironment("BLOCKCHAIN_OPERATOR_ADDRESS"),
        requiredEnvironment("BLOCKCHAIN_OWNER_ADDRESS"));
  }

  @Test
  void signsOfflineWithGeneratedV3Keystore(@TempDir Path directory) throws Exception {
    var wallet = createFixture(directory);

    assertOfflineSignature(wallet.path(), FIXTURE_PASSWORD, wallet.address(), OWNER_ADDRESS);
  }

  @Test
  void acceptsPublicAddressWithMixedCaseAndOptionalHexPrefix() {
    var address = "bD".repeat(20);

    for (String prefix : new String[] {"", "0x", "0X"}) {
      verifyKeystorePublicAddress(
          KEYSTORE_JSON.createObjectNode().put("address", prefix + address).toString(),
          "0x" + address.toLowerCase(Locale.ROOT),
          OWNER_ADDRESS);
    }
  }

  @Test
  void rejectsOwnerAndOtherPublicAddressesBeforeDecryption(@TempDir Path directory)
      throws Exception {
    var path = directory.resolve("synthetic-wallet.json");
    Files.writeString(
        path, KEYSTORE_JSON.createObjectNode().put("address", OWNER_ADDRESS).toString());
    assertRejectedBeforeDecryption(path, OWNER_KEYSTORE);

    Files.writeString(
        path, KEYSTORE_JSON.createObjectNode().put("address", TEST_RECIPIENT).toString());
    assertRejectedBeforeDecryption(path, ADDRESS_MISMATCH);
  }

  @ParameterizedTest
  @ValueSource(strings = {"{}", "{\"address\":123}", "{\"address\":\"invalid\"}"})
  void rejectsMissingOrInvalidPublicAddressBeforeDecryption(String json, @TempDir Path directory)
      throws Exception {
    var path = Files.writeString(directory.resolve("synthetic-wallet.json"), json);
    assertRejectedBeforeDecryption(path, INVALID_KEYSTORE_ADDRESS);
  }

  @Test
  void rejectsZeroAndDuplicatePublicAddressesBeforeDecryption(@TempDir Path directory)
      throws Exception {
    var path = directory.resolve("synthetic-wallet.json");
    Files.writeString(
        path, KEYSTORE_JSON.createObjectNode().put("address", "0".repeat(40)).toString());
    assertRejectedBeforeDecryption(path, INVALID_KEYSTORE_ADDRESS);

    Files.writeString(
        path, "{\"address\":\"" + OTHER_ADDRESS + "\",\"address\":\"" + OWNER_ADDRESS + "\"}");
    assertRejectedBeforeDecryption(path, INVALID_KEYSTORE_JSON);
  }

  @Test
  void rejectsDifferentDecryptedAddressEvenWhenPublicFieldMatches(@TempDir Path directory)
      throws Exception {
    var wallet = createFixture(directory);
    var json = (ObjectNode) KEYSTORE_JSON.readTree(Files.readString(wallet.path()));
    json.put("address", OTHER_ADDRESS.substring(2));
    Files.writeString(wallet.path(), json.toString());

    try (var signing = mockStatic(TransactionEncoder.class)) {
      var error =
          assertThrows(
              AssertionError.class,
              () ->
                  assertOfflineSignature(
                      wallet.path(), FIXTURE_PASSWORD, OTHER_ADDRESS, OWNER_ADDRESS));
      assertTrue(
          error.getMessage().startsWith("Keystore address must match the configured Operator"),
          "Expected rejection after decryption");
      signing.verifyNoInteractions();
    }
  }

  @Test
  void rejectsWrongPasswordBeforeRpc(@TempDir Path directory) throws Exception {
    var wallet = createFixture(directory);
    var rpc = mock(SepoliaRpc.class);
    var jdbc = mock(JdbcClient.class);
    var signer =
        new DispatchSigner(fixtureEnvironment(wallet, "wrong-fixture-password"), jdbc, rpc);

    var error =
        assertThrowsExactly(
            IllegalStateException.class,
            () -> signer.sign(OPERATOR_CALL, signer.sender(OPERATOR_CALL)));

    assertTrue("Signer unavailable".equals(error.getMessage()), "Expected password rejection");
    assertTrue(error.getCause() == null, "Signer rejection must omit the original exception");
    verifyNoInteractions(rpc, jdbc);
  }

  @Test
  void rejectsMismatchedWalletAddressBeforeRpc(@TempDir Path directory) throws Exception {
    var wallet = createFixture(directory);
    var environment =
        fixtureEnvironment(wallet, FIXTURE_PASSWORD)
            .withProperty("BLOCKCHAIN_OPERATOR_ADDRESS", OTHER_ADDRESS);
    var rpc = mock(SepoliaRpc.class);
    var jdbc = mock(JdbcClient.class);
    var signer = new DispatchSigner(environment, jdbc, rpc);

    var error =
        assertThrowsExactly(
            IllegalArgumentException.class,
            () -> signer.sign(OPERATOR_CALL, signer.sender(OPERATOR_CALL)));

    assertTrue("Signer mismatch".equals(error.getMessage()), "Expected wallet-address rejection");
    verifyNoInteractions(rpc, jdbc);
  }

  @Test
  void rejectsOwnerAddressAsOperatorBeforeAccessingKeystore() {
    var environment =
        new MockEnvironment()
            .withProperty("BLOCKCHAIN_OPERATOR_ADDRESS", OWNER_ADDRESS)
            .withProperty("BLOCKCHAIN_OWNER_ADDRESS", "0x" + "A".repeat(40));
    var rpc = mock(SepoliaRpc.class);
    var jdbc = mock(JdbcClient.class);
    var signer = new DispatchSigner(environment, jdbc, rpc);

    var error =
        assertThrowsExactly(IllegalArgumentException.class, () -> signer.sender(OPERATOR_CALL));

    assertTrue("Invalid signer".equals(error.getMessage()), "Expected Owner-address rejection");
    verifyNoInteractions(rpc, jdbc);
  }

  private static String requiredEnvironment(String name) {
    String value = System.getenv(name);
    assertTrue(value != null && !value.isBlank(), name + " must be provided");
    return value;
  }

  private static Path readableKeystorePath(String path) {
    try {
      var keystore = Path.of(path);
      assertTrue(
          Files.isRegularFile(keystore) && Files.isReadable(keystore),
          "Operator Keystore must be a readable file");
      return keystore;
    } catch (RuntimeException exception) {
      throw new AssertionError("Operator Keystore path could not be used");
    }
  }

  private static void assertOfflineSignature(
      Path path, String password, String operatorAddress, String ownerAddress) {
    assertTrue(isAddress(operatorAddress), "Operator address must be a valid nonzero address");
    assertTrue(isAddress(ownerAddress), "Owner address must be a valid nonzero address");
    assertTrue(
        !operatorAddress.equalsIgnoreCase(ownerAddress), "Owner and Operator must be different");

    String json;
    try {
      json = Files.readString(path);
    } catch (Exception exception) {
      throw new AssertionError("Operator Keystore could not be read");
    }
    verifyKeystorePublicAddress(json, operatorAddress, ownerAddress);

    Credentials credentials;
    try {
      credentials = WalletUtils.loadJsonCredentials(password, json);
    } catch (Exception exception) {
      throw new AssertionError("Operator V3 Keystore could not be decrypted");
    }
    assertTrue(
        operatorAddress.equalsIgnoreCase(credentials.getAddress()),
        "Keystore address must match the configured Operator");

    var transaction =
        RawTransaction.createTransaction(
            BigInteger.ZERO,
            BigInteger.ZERO,
            BigInteger.ZERO,
            TEST_RECIPIENT,
            BigInteger.ZERO,
            "0x");
    byte[] raw = new byte[0];
    try {
      raw = TransactionEncoder.signMessage(transaction, SEPOLIA_CHAIN_ID, credentials);
      var signed = (SignedRawTransaction) TransactionDecoder.decode(Numeric.toHexString(raw));
      assertEquals(SEPOLIA_CHAIN_ID, signed.getChainId());
      assertEquals(BigInteger.ZERO, signed.getValue());
      assertEquals(BigInteger.ZERO, signed.getGasLimit());
      assertTrue(operatorAddress.equalsIgnoreCase(signed.getFrom()), "Unexpected recovered sender");
    } catch (Exception exception) {
      throw new AssertionError("Offline signing or sender recovery failed");
    } finally {
      Arrays.fill(raw, (byte) 0);
    }
  }

  private static void verifyKeystorePublicAddress(
      String json, String operatorAddress, String ownerAddress) {
    String address;
    try {
      var field = KEYSTORE_JSON.readTree(json).path("address");
      address = field.isString() ? field.stringValue().replaceFirst("(?i)^0x", "") : "";
    } catch (RuntimeException exception) {
      throw new AssertionError(INVALID_KEYSTORE_JSON);
    }
    String publicAddress = "0x" + address;
    assertTrue(isAddress(publicAddress), INVALID_KEYSTORE_ADDRESS);
    assertTrue(!publicAddress.equalsIgnoreCase(ownerAddress), OWNER_KEYSTORE);
    assertTrue(publicAddress.equalsIgnoreCase(operatorAddress), ADDRESS_MISMATCH);
  }

  private static void assertRejectedBeforeDecryption(Path path, String expected) {
    try (var decryption = mockStatic(WalletUtils.class);
        var signing = mockStatic(TransactionEncoder.class)) {
      var error =
          assertThrows(
              AssertionError.class,
              () -> assertOfflineSignature(path, FIXTURE_PASSWORD, OTHER_ADDRESS, OWNER_ADDRESS));
      assertTrue(error.getMessage().startsWith(expected), "Expected rejection before decryption");
      decryption.verifyNoInteractions();
      signing.verifyNoInteractions();
    }
  }

  private static boolean isAddress(String address) {
    return address.matches("0x[0-9a-fA-F]{40}") && !address.matches("0x0{40}");
  }

  private static FixtureWallet createFixture(Path directory) throws Exception {
    var keyPair = Keys.createEcKeyPair();
    var filename =
        WalletUtils.generateWalletFile(FIXTURE_PASSWORD, keyPair, directory.toFile(), false);
    return new FixtureWallet(directory.resolve(filename), Credentials.create(keyPair).getAddress());
  }

  private static MockEnvironment fixtureEnvironment(FixtureWallet wallet, String password) {
    return new MockEnvironment()
        .withProperty("BLOCKCHAIN_OPERATOR_KEYSTORE_PATH", wallet.path().toString())
        .withProperty("BLOCKCHAIN_OPERATOR_KEYSTORE_PASSWORD", password)
        .withProperty("BLOCKCHAIN_OPERATOR_ADDRESS", wallet.address())
        .withProperty("BLOCKCHAIN_OWNER_ADDRESS", OWNER_ADDRESS);
  }

  private record FixtureWallet(Path path, String address) {}
}
