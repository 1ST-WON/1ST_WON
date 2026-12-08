package com.woncoin.mts.trading.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.ValueDeserializer;
import tools.jackson.databind.annotation.JsonDeserialize;

public final class Orders {
  private Orders() {}

  public record Create(
      @NotNull UUID accountId,
      @NotNull UUID securityId,
      @NotNull Side side,
      @NotNull @Pattern(regexp = "[1-9][0-9]{0,77}") @JsonDeserialize(using = StrictString.class)
          String quantity,
      @NotNull @Pattern(regexp = "[1-9][0-9]{0,18}") @JsonDeserialize(using = StrictString.class)
          String limitPrice) {}

  public record Cancel(@NotNull @Min(0) Long expectedVersion) {}

  public record Order(
      UUID orderId,
      Status status,
      String filledQuantity,
      String remainingQuantity,
      String reservedQuantity,
      String reservedCash,
      String limitPrice,
      String estimatedFee,
      long version) {}

  public record Cancellation(
      UUID cancellationId,
      Status status,
      String canceledQuantity,
      String pendingSettlementQuantity) {}

  public enum Side {
    BUY,
    SELL
  }

  public enum Status {
    RECEIVED,
    ROUTING,
    OPEN,
    PARTIALLY_FILLED,
    FILLED,
    CANCEL_PENDING,
    CANCELLED,
    REJECTED
  }

  public static class StrictString extends ValueDeserializer<String> {
    @Override
    public String deserialize(JsonParser parser, DeserializationContext context) {
      if (!parser.hasToken(JsonToken.VALUE_STRING)) {
        return (String) context.handleUnexpectedToken(String.class, parser);
      }
      return parser.getString();
    }
  }
}
