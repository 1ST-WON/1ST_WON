package com.woncoin.broker.account.dto;

import com.woncoin.broker.global.web.StrictJsonString;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import java.time.Instant;
import java.util.UUID;
import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;
import tools.jackson.databind.annotation.JsonDeserialize;

public final class InvestorSetup {

  private InvestorSetup() {}

  public record VerificationRequest(
      @NotBlank @JsonDeserialize(using = StrictJsonString.class) String verificationType,
      @NotNull
          @Pattern(regexp = "VERIFIED|REJECTED")
          @JsonDeserialize(using = StrictJsonString.class)
          String outcome,
      Instant expiresAt) {}

  public record VerificationCreated(UUID verificationRecordId, String status) {}

  public record WalletBindingRequest(
      @NotNull @Positive @JsonDeserialize(using = ChainIdParser.class) Long chainId,
      @NotNull
          @Pattern(regexp = "0x[0-9a-fA-F]{40}")
          @JsonDeserialize(using = StrictJsonString.class)
          String walletAddress) {}

  public record WalletBindingAccepted(UUID bindingId, String status) {}

  public static class ChainIdParser extends ValueDeserializer<Long> {

    @Override
    public Long deserialize(JsonParser parser, DeserializationContext context) {
      if (!parser.hasToken(JsonToken.VALUE_NUMBER_INT)) {
        return (Long) context.handleUnexpectedToken(Long.class, parser);
      }
      return parser.getLongValue();
    }
  }
}
