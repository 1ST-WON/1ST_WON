package com.woncoin.common.mts;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;
import tools.jackson.databind.annotation.JsonDeserialize;

public final class InvestorReadiness {

  private InvestorReadiness() {}

  public record Account(
      UUID accountId,
      String status,
      boolean subscriptionEnabled,
      boolean tradingEnabled,
      boolean pinRegistered) {}

  public record DisclosureRequest(
      @NotNull UUID accountId, @NotNull @PositiveOrZero Integer disclosureVersion) {}

  public record DisclosureAcknowledged(
      UUID acknowledgmentId, boolean eligible, List<String> reasonCodes, Instant checkedAt) {}

  public record OrderValidationRequest(
      @NotNull UUID accountId,
      @NotNull UUID securityId,
      @NotNull @Pattern(regexp = "BUY|SELL") @JsonDeserialize(using = TextValue.class) String side,
      @NotNull @Pattern(regexp = "[1-9][0-9]{0,77}") @JsonDeserialize(using = TextValue.class)
          String quantity,
      @NotNull @Pattern(regexp = "[1-9][0-9]{0,18}") @JsonDeserialize(using = TextValue.class)
          String limitPrice) {}

  public record OrderValidation(
      boolean eligible,
      String estimatedFee,
      String requiredCash,
      String availableQuantity,
      List<String> reasonCodes) {}

  public static class TextValue extends ValueDeserializer<String> {
    @Override
    public String deserialize(JsonParser parser, DeserializationContext context) {
      if (!parser.hasToken(JsonToken.VALUE_STRING)) {
        return (String) context.handleUnexpectedToken(String.class, parser);
      }
      return parser.getString();
    }
  }
}
