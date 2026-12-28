package com.woncoin.broker.global.security;

import com.woncoin.broker.auth.entity.UserRole;
import com.woncoin.common.security.SecurityPolicy;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;

@Configuration
public class BrokerSecurityPolicyConfig {

  @Bean
  public SecurityPolicy securityPolicy() {
    var paths = PathPatternRequestMatcher.withDefaults();
    return new SecurityPolicy(
        "broker",
        Arrays.stream(UserRole.values()).map(Enum::name).collect(Collectors.toSet()),
        List.of(
            paths.matcher(HttpMethod.POST, "/api/v1/broker/auth/login"),
            paths.matcher(HttpMethod.POST, "/api/v1/broker/auth/refresh")),
        "/api/v1/broker/**",
        List.of(
            paths.matcher(HttpMethod.GET, "/api/v1/companies"),
            paths.matcher(HttpMethod.GET, "/api/v1/companies/{id}"),
            paths.matcher(HttpMethod.GET, "/api/v1/project-reviews"),
            paths.matcher(HttpMethod.GET, "/api/v1/project-reviews/{id}"),
            paths.matcher(HttpMethod.POST, "/api/v1/project-reviews/{id}/risk-diagnosis"),
            paths.matcher(
                HttpMethod.GET, "/api/v1/project-reviews/{id}/documents/{documentId}/file"),
            paths.matcher(HttpMethod.GET, "/api/v1/issuance-applications"),
            paths.matcher(HttpMethod.GET, "/api/v1/issuance-applications/{id}"),
            paths.matcher(HttpMethod.GET, "/api/v1/performance-reports"),
            paths.matcher(HttpMethod.GET, "/api/v1/performance-reports/{id}"),
            paths.matcher(HttpMethod.POST, "/api/v1/performance-reports/{id}/decisions"),
            paths.matcher(HttpMethod.GET, "/api/v1/distributions"),
            paths.matcher(HttpMethod.GET, "/api/v1/distributions/{id}"),
            paths.matcher(HttpMethod.POST, "/api/v1/distributions/{id}/confirmations"),
            paths.matcher(HttpMethod.POST, "/api/v1/distributions/{id}/payments"),
            paths.matcher(HttpMethod.GET, "/api/v1/distributions/{id}/payments"),
            paths.matcher(HttpMethod.POST, "/api/v1/issuance-applications/{id}/decisions"),
            paths.matcher(HttpMethod.POST, "/api/v1/issuance-applications/{id}/contracts"),
            paths.matcher(HttpMethod.GET, "/api/v1/issuance-applications/{id}/contracts"),
            paths.matcher(HttpMethod.POST, "/api/v1/issuance-applications/{id}/contract-documents"),
            paths.matcher(
                HttpMethod.GET, "/api/v1/issuance-applications/{id}/contracts/{contractId}/pdf"),
            paths.matcher(HttpMethod.POST, "/api/v1/project-reviews/{id}/supplement-requests"),
            paths.matcher(HttpMethod.POST, "/api/v1/project-reviews/{id}/decisions"),
            paths.matcher(HttpMethod.POST, "/api/v1/companies/{id}/registration-decisions"),
            paths.matcher(HttpMethod.POST, "/api/v1/offerings"),
            paths.matcher(HttpMethod.POST, "/api/v1/offerings/{id}/filing-results"),
            paths.matcher(HttpMethod.GET, "/api/v1/offerings/{id}/filing-results/file"),
            paths.matcher(
                HttpMethod.GET, "/api/v1/offerings/{id}/filing-results/attachments/{type}"),
            paths.matcher(HttpMethod.GET, "/api/v1/offerings/{id}/disclosures/file"),
            paths.matcher(HttpMethod.GET, "/api/v1/offerings/filing-results"),
            paths.matcher(HttpMethod.GET, "/api/v1/offerings/{id}/filing-results"),
            paths.matcher(HttpMethod.GET, "/api/v1/offerings/publications"),
            paths.matcher(HttpMethod.GET, "/api/v1/offerings/{id}/publications"),
            paths.matcher(HttpMethod.POST, "/api/v1/offerings/{id}/publications"),
            paths.matcher(HttpMethod.GET, "/api/v1/offerings/{id}/subscriptions"),
            paths.matcher(HttpMethod.POST, "/api/v1/offerings/{id}/allocation-runs"),
            paths.matcher(HttpMethod.GET, "/api/v1/offerings/{id}/allocation-runs"),
            paths.matcher(HttpMethod.POST, "/api/v1/offerings/{id}/payment-reconciliations"),
            paths.matcher(HttpMethod.GET, "/api/v1/offerings/{id}/payment-reconciliations"),
            paths.matcher(HttpMethod.POST, "/api/v1/offerings/{id}/electronic-registrations"),
            paths.matcher(HttpMethod.POST, "/api/v1/electronic-registrations/{id}/decisions"),
            paths.matcher(HttpMethod.GET, "/api/v1/electronic-registrations/{id}"),
            paths.matcher(HttpMethod.POST, "/api/v1/securities/{id}/funding-payouts"),
            paths.matcher(HttpMethod.GET, "/api/v1/securities/{id}/funding-payouts/{payoutId}"),
            paths.matcher(HttpMethod.POST, "/api/v1/securities/{id}/distribution-rounds"),
            paths.matcher(HttpMethod.POST, "/api/v1/securities"),
            paths.matcher(HttpMethod.GET, "/api/v1/securities"),
            paths.matcher(HttpMethod.GET, "/api/v1/securities/{id}"),
            paths.matcher(HttpMethod.POST, "/api/v1/executions"),
            paths.matcher(HttpMethod.GET, "/api/v1/executions"),
            paths.matcher(HttpMethod.GET, "/api/v1/orders"),
            paths.matcher(HttpMethod.GET, "/api/v1/orders/{id}"),
            paths.matcher(HttpMethod.GET, "/api/v1/executions/{tradeId}"),
            paths.matcher(HttpMethod.GET, "/api/v1/securities/{id}/positions"),
            paths.matcher(HttpMethod.GET, "/api/v1/securities/{id}/rights-events"),
            paths.matcher(HttpMethod.GET, "/api/v1/reconciliation-cases"),
            paths.matcher(HttpMethod.GET, "/api/v1/reconciliation-cases/{id}"),
            paths.matcher(HttpMethod.POST, "/api/v1/reconciliation-cases/{id}/retries"),
            paths.matcher(HttpMethod.POST, "/api/v1/securities/{id}/closeouts"),
            paths.matcher(HttpMethod.GET, "/api/v1/closeouts/{id}"),
            paths.matcher(HttpMethod.GET, "/api/v1/closeouts/{id}/manifest"),
            paths.matcher(HttpMethod.POST, "/api/v1/closeouts/{id}/owner-approvals"),
            paths.matcher(HttpMethod.POST, "/api/v1/securities/{id}/issuances"),
            paths.matcher(HttpMethod.GET, "/api/v1/issuances/{id}"),
            paths.matcher(HttpMethod.GET, "/api/v1/issuances/{id}/manifest"),
            paths.matcher(HttpMethod.POST, "/api/v1/issuances/{id}/owner-approvals"),
            paths.matcher(HttpMethod.POST, "/api/v1/securities/{id}/chain-registrations"),
            paths.matcher(HttpMethod.GET, "/api/v1/securities/{id}/chain-registration"),
            paths.matcher(HttpMethod.POST, "/api/v1/securities/{id}/identity-registrations"),
            paths.matcher(HttpMethod.GET, "/api/v1/securities/{id}/identity-registrations"),
            paths.matcher(HttpMethod.POST, "/api/v1/securities/{id}/transfer-restrictions"),
            paths.matcher(HttpMethod.POST, "/api/v1/securities/{id}/trading-suspensions"),
            paths.matcher(HttpMethod.POST, "/api/v1/securities/{id}/trading-resumptions"),
            paths.matcher(
                HttpMethod.GET, "/api/v1/securities/{id}/control-operations/{operationId}"),
            paths.matcher(HttpMethod.POST, "/api/v1/investors/{id}/verifications"),
            paths.matcher(HttpMethod.POST, "/api/v1/accounts/{id}/wallet-bindings"),
            paths.matcher(HttpMethod.GET, "/api/v1/investor-onboarding/accounts"),
            paths.matcher(HttpMethod.GET, "/api/v1/investor-onboarding/accounts/{id}"),
            paths.matcher(HttpMethod.GET, "/api/v1/chain-operations"),
            paths.matcher(HttpMethod.GET, "/api/v1/chain-operations/{id}"),
            paths.matcher(HttpMethod.GET, "/api/v1/chain-transaction-attempts/{txHash}"),
            paths.matcher(HttpMethod.POST, "/api/v1/securities/{id}/trading-activations")));
  }
}
