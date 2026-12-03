package com.woncoin.broker.trading.service;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.ObjectMapper;

@Component
class TradingSupportApprovalVerifier {

  private final Map<UUID, String> approvals;

  TradingSupportApprovalVerifier(
      @Value("${BROKER_TRADING_SUPPORT_APPROVALS:}") String configuration, ObjectMapper mapper) {
    this.approvals = load(configuration, mapper);
  }

  boolean isConfigured() {
    return !approvals.isEmpty();
  }

  boolean isApproved(UUID securityId, String supportReference) {
    return supportReference.equals(approvals.get(securityId));
  }

  private Map<UUID, String> load(String configuration, ObjectMapper mapper) {
    if (configuration.isBlank()) {
      return Map.of();
    }
    try {
      var root =
          mapper
              .reader()
              .with(DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY)
              .readTree(configuration);
      if (!root.isObject()) {
        throw invalidConfiguration();
      }
      var entries = new HashMap<UUID, String>();
      for (var property : root.properties()) {
        UUID securityId = UUID.fromString(property.getKey());
        String reference = property.getValue().stringValue("");
        if (!securityId.toString().equalsIgnoreCase(property.getKey())
            || reference.isBlank()
            || reference.length() > 200
            || entries.putIfAbsent(securityId, reference) != null) {
          throw invalidConfiguration();
        }
      }
      return Map.copyOf(entries);
    } catch (JacksonException | IllegalArgumentException exception) {
      throw invalidConfiguration();
    }
  }

  private IllegalStateException invalidConfiguration() {
    return new IllegalStateException(
        "BROKER_TRADING_SUPPORT_APPROVALS는 종목 UUID와 승인 참조 문자열의 JSON 객체여야 합니다.");
  }
}
