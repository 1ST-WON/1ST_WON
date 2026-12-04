package com.woncoin.broker.blockchain.service;

import static com.woncoin.broker.blockchain.service.ControlFailure.INVALID_DISPATCH;

import com.woncoin.broker.blockchain.dto.DispatchRequest;
import com.woncoin.common.exception.BusinessException;
import java.math.BigInteger;
import java.nio.file.Path;
import java.util.Locale;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.web3j.crypto.*;
import org.web3j.utils.Numeric;

@Component
@RequiredArgsConstructor
class DispatchSigner {
  private final Environment env;
  private final JdbcClient jdbc;
  private final SepoliaRpc rpc;

  @Autowired private ChainControls controls;

  record Signed(String sender, BigInteger nonce, String hash, String raw) {
    @Override
    public String toString() {
      return hash;
    }
  }

  String sender(DispatchRequest.Call call) {
    String address =
        call.role() == DispatchRequest.Role.OPERATOR
            ? env.getRequiredProperty("BLOCKCHAIN_OPERATOR_ADDRESS")
            : jdbc.sql(
                    "SELECT wallet_address FROM broker.wallet_bindings WHERE id=? AND chain_id=11155111 AND status='ACTIVE'")
                .param(call.walletBindingId())
                .query(String.class)
                .optional()
                .orElseThrow(IllegalArgumentException::new);
    if (!address.matches("0x[0-9a-fA-F]{40}")
        || address.matches("0x0{40}")
        || address.equalsIgnoreCase(env.getRequiredProperty("BLOCKCHAIN_OWNER_ADDRESS"))
        || (call.role() == DispatchRequest.Role.INVESTOR
            && address.equalsIgnoreCase(env.getRequiredProperty("BLOCKCHAIN_OPERATOR_ADDRESS"))))
      throw new IllegalArgumentException("Invalid signer");
    return address.toLowerCase(Locale.ROOT);
  }

  void verify(DispatchRequest req, DispatchRequest.Call c) {
    if (ChainControls.OPERATIONS.contains(req.operationType())) {
      if (controls == null) throw new BusinessException(INVALID_DISPATCH);
      controls.verifyBeforeSigning(req, c);
      return;
    }
    String signature =
        switch (c.phase()) {
          case ISSUE -> "issue(bytes32,address[],uint256[])";
          case TRANSFER -> "settle(bytes32,address,address,uint256)";
          case REDEEM -> "redeem(bytes32,address[],uint256[])";
          case UNPAUSE -> "unpauseForIssuance()";
          case PAUSE -> "pauseTransfers()";
          case APPROVE_ALLOWANCE -> "approve(address,uint256)";
          case REGISTER -> "registerIdentity(address,address,uint16)";
          case RESTRICT, SUSPEND_TRADING, RESUME_TRADING ->
              throw new BusinessException(INVALID_DISPATCH);
        };
    String kind =
        switch (c.phase()) {
          case ISSUE, UNPAUSE -> "InitialIssuance";
          case REDEEM, PAUSE -> "FinalRedemption";
          case TRANSFER -> "TradeSettlement";
          case APPROVE_ALLOWANCE -> "Token";
          case REGISTER -> "IdentityRegistry";
          case RESTRICT, SUSPEND_TRADING, RESUME_TRADING ->
              throw new BusinessException(INVALID_DISPATCH);
        };
    if (!c.data().startsWith(Hash.sha3String(signature).substring(0, 10))
        || !registered(req, c.target(), kind))
      throw new IllegalArgumentException("Unverified call");
    if (c.phase() == DispatchRequest.Phase.APPROVE_ALLOWANCE
        && (c.data().length() != 138
            || !c.data().substring(10, 34).equals("0".repeat(24))
            || !registered(req, "0x" + c.data().substring(34, 74), "TradeSettlement")))
      throw new IllegalArgumentException("Unverified spender");
    if ((c.phase() == DispatchRequest.Phase.ISSUE
            || c.phase() == DispatchRequest.Phase.REDEEM
            || c.phase() == DispatchRequest.Phase.TRANSFER)
        && !c.data().substring(10).startsWith(req.workKey().substring(2)))
      throw new IllegalArgumentException("Work key mismatch");
  }

  private boolean registered(DispatchRequest req, String addr, String kind) {
    return jdbc.sql(
            """
            SELECT EXISTS (SELECT 1 FROM broker.contract_registrations WHERE security_id=? AND chain_id=11155111
              AND contract_address=? AND lower(replace(contract_type,'_',''))=lower(?) AND status='VERIFIED')
            """)
        .params(req.securityId(), addr, kind)
        .query(Boolean.class)
        .single();
  }

  Signed sign(DispatchRequest.Call call, String sender) {
    String prefix =
        call.role() == DispatchRequest.Role.OPERATOR
            ? "BLOCKCHAIN_OPERATOR"
            : "BLOCKCHAIN_INVESTOR_"
                + call.walletBindingId().toString().replace('-', '_').toUpperCase(Locale.ROOT);
    Credentials credentials;
    try {
      credentials =
          WalletUtils.loadCredentials(
              env.getRequiredProperty(prefix + "_KEYSTORE_PASSWORD"),
              Path.of(env.getRequiredProperty(prefix + "_KEYSTORE_PATH")).toFile());
    } catch (Exception e) {
      throw new IllegalStateException("Signer unavailable");
    }
    if (!credentials.getAddress().equalsIgnoreCase(sender))
      throw new IllegalArgumentException("Signer mismatch");
    BigInteger nonce = rpc.quantity(rpc.rpc("eth_getTransactionCount", sender, "pending"));
    BigInteger price = rpc.quantity(rpc.rpc("eth_gasPrice"));
    BigInteger gas =
        rpc.quantity(
            rpc.rpc(
                "eth_estimateGas",
                Map.of("from", sender, "to", call.target(), "data", call.data())));
    var unsigned =
        RawTransaction.createTransaction(
            nonce, price, gas, call.target(), BigInteger.ZERO, call.data());
    byte[] raw = TransactionEncoder.signMessage(unsigned, 11155111L, credentials);
    return new Signed(sender, nonce, Numeric.toHexString(Hash.sha3(raw)), Numeric.toHexString(raw));
  }
}
