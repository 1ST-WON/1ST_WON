package com.woncoin.broker.integration.dto;

import com.woncoin.common.validation.NoNullCharacter;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

public final class IssuerEvents {
  private IssuerEvents() {}

  public record Request(
      @NotNull UUID eventId,
      @NotBlank String eventType,
      @NotBlank String aggregateId,
      @NotNull Instant occurredAt,
      @NotNull JsonNode payload) {}

  public record CompanyRegistration(
      @NotNull UUID companyId,
      @NotBlank @Size(max = 100) @NoNullCharacter String name,
      @NotNull @Pattern(regexp = "[0-9]{10}") String businessNumber,
      @NotNull Instant requestedAt) {}

  public record Response(UUID eventId, Outcome outcome) {}

  public enum Outcome {
    APPLIED,
    DUPLICATE,
    IGNORED
  }
}
