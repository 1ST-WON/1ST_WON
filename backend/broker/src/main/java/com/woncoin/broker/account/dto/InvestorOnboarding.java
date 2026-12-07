package com.woncoin.broker.account.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class InvestorOnboarding {
  private InvestorOnboarding() {}

  public enum Stage {
    VERIFICATION_REQUIRED,
    WALLET_REQUIRED,
    IDENTITY_REQUIRED,
    IDENTITY_PENDING,
    IDENTITY_COMPLETE
  }

  public record Filter(
      UUID securityId, Stage stage, @Min(0) Integer page, @Min(1) @Max(100) Integer size) {
    public Filter {
      page = page == null ? 0 : page;
      size = size == null ? 15 : size;
    }
  }

  public record Account(
      UUID accountId,
      UUID investorId,
      String accountStatus,
      UUID verificationRecordId,
      String verificationStatus,
      Instant expiresAt,
      String walletAddress,
      String walletStatus,
      String identityStatus,
      Stage stage,
      @JsonProperty("_links") Map<String, String> links) {}

  public record Page(List<Account> items, int page, int size, long totalCount) {}
}
