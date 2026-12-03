package com.woncoin.broker.blockchain.service;

import static com.woncoin.broker.account.service.InvestorSetupErrorCode.WALLET_MISMATCH;
import static com.woncoin.broker.account.service.InvestorSetupErrorCode.WALLET_NOT_CONFIGURED;
import static com.woncoin.common.exception.CommonErrorCode.INVALID_INPUT;

import com.woncoin.common.exception.BusinessException;
import java.io.IOException;
import java.nio.file.Path;
import java.util.Locale;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import org.web3j.crypto.WalletUtils;
import org.web3j.crypto.exception.CipherException;

@Component
@RequiredArgsConstructor
public class InvestorDemoWallet {

  private final Environment environment;
  private final SepoliaRpc rpc;

  public void verify(UUID accountId, long chainId, String address) {
    if (chainId != rpc.chainId() || address.equals("0x" + "0".repeat(40))) {
      throw new BusinessException(INVALID_INPUT);
    }
    if (address.equalsIgnoreCase(environment.getProperty("BLOCKCHAIN_OWNER_ADDRESS"))
        || address.equalsIgnoreCase(environment.getProperty("BLOCKCHAIN_OPERATOR_ADDRESS"))) {
      throw new BusinessException(WALLET_MISMATCH);
    }

    String prefix =
        "BLOCKCHAIN_DEMO_ACCOUNT_"
            + accountId.toString().replace('-', '_').toUpperCase(Locale.ROOT);
    String path = environment.getProperty(prefix + "_KEYSTORE_PATH", "");
    String password = environment.getProperty(prefix + "_KEYSTORE_PASSWORD", "");
    if (path.isBlank() || password.isEmpty()) {
      throw new BusinessException(WALLET_NOT_CONFIGURED);
    }
    String configuredAddress;
    try {
      configuredAddress =
          WalletUtils.loadCredentials(password, Path.of(path).toFile()).getAddress();
    } catch (IOException | CipherException | IllegalArgumentException exception) {
      throw new BusinessException(WALLET_NOT_CONFIGURED);
    }
    if (!address.equalsIgnoreCase(configuredAddress)) {
      throw new BusinessException(WALLET_MISMATCH);
    }
  }
}
