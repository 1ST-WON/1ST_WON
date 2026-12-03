package com.woncoin.broker.blockchain.dto;

import com.woncoin.broker.global.web.StrictJsonString;
import com.woncoin.common.validation.MaxUtf8Bytes;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import tools.jackson.databind.annotation.JsonDeserialize;

public final class ChainRegistration {

  public static final String ADDRESS = "0x[0-9a-fA-F]{40}";
  public static final String HASH = "0x[0-9a-fA-F]{64}";

  private ChainRegistration() {}

  public record Request(
      @NotBlank @MaxUtf8Bytes(256) @JsonDeserialize(using = StrictJsonString.class)
          String factorySalt,
      @NotBlank @Pattern(regexp = ADDRESS) String tokenAddress,
      @NotNull @Size(min = 8, max = 8)
          Map<@NotBlank String, @NotBlank @Pattern(regexp = ADDRESS) String> contractAddresses,
      @NotBlank @Pattern(regexp = HASH) String creationTxHash,
      @NotNull @Size(max = 32) List<@NotBlank @Pattern(regexp = HASH) String> setupTxHashes) {}

  public enum ContractType {
    TOKEN("token"),
    IDENTITY_REGISTRY("identityRegistry"),
    IDENTITY_REGISTRY_STORAGE("identityRegistryStorage"),
    TRUSTED_ISSUERS_REGISTRY("trustedIssuersRegistry"),
    CLAIM_TOPICS_REGISTRY("claimTopicsRegistry"),
    COMPLIANCE("compliance"),
    INITIAL_ISSUANCE("initialIssuance"),
    TRADE_SETTLEMENT("tradeSettlement"),
    FINAL_REDEMPTION("finalRedemption");

    private final String key;

    ContractType(String key) {
      this.key = key;
    }

    public String key() {
      return key;
    }

    public static Optional<ContractType> fromKey(String key) {
      return Arrays.stream(values()).filter(type -> type.key.equals(key)).findFirst();
    }
  }

  public record Accepted(UUID registrationId, UUID operationId, String status) {}

  public record VerificationAccepted(
      UUID registrationId, UUID operationId, String phase, String verifiedBlockHash) {}

  public record Details(
      UUID operationId,
      String operationStatus,
      String status,
      String failureCode,
      List<Contract> registrations) {}

  public record Contract(
      UUID registrationId,
      String contractType,
      String contractAddress,
      String status,
      String deploymentTxHash,
      String verifiedBlockHash) {}

  public record Work(
      UUID operationId,
      UUID securityId,
      UUID registrationId,
      long chainId,
      String failureCode,
      Request request) {}

  public record Evidence(
      String blockHash,
      String implementationVersion,
      List<VerifiedContract> contracts,
      List<Role> roles) {}

  public record VerifiedContract(
      ContractType type, String address, String codeHash, String deploymentTxHash) {}

  public record Role(ContractType contractType, String type, String address) {}
}
