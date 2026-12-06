package com.woncoin.broker.global.outbox;

import com.woncoin.broker.global.client.IssuerCompanyClient;
import com.woncoin.broker.projectreview.repository.ProjectReviewRepository;
import com.woncoin.broker.projectreview.service.ReviewApplyingSender;
import com.woncoin.common.integration.InboxRecorder;
import com.woncoin.common.integration.OutboxRelay;
import com.woncoin.common.integration.OutboxWriter;
import com.woncoin.common.integration.RelaySettings;
import java.time.Duration;
import java.util.Set;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

@Configuration
public class CompanyDecisionRelayConfig {
  public static final String EVENT_TYPE = "COMPANY_REGISTRATION_DECIDED";
  public static final String PROJECT_REVIEW_STATUS_CHANGED = "PROJECT_REVIEW_STATUS_CHANGED";
  public static final String ISSUANCE_APPLICATION_DECIDED = "ISSUANCE_APPLICATION_DECIDED";
  public static final String PROJECT_OFFERING_LINKED = "PROJECT_OFFERING_LINKED";
  public static final String PROJECT_SECURITY_ISSUED = "PROJECT_SECURITY_ISSUED";

  @Bean
  InboxRecorder brokerInboxRecorder(JdbcClient jdbc) {
    return new InboxRecorder("broker", jdbc);
  }

  @Bean
  OutboxWriter brokerOutboxWriter(JdbcClient jdbc, ObjectMapper mapper) {
    return new OutboxWriter("broker", jdbc, mapper);
  }

  @Bean
  OutboxRelay companyDecisionRelay(
      JdbcClient jdbc,
      PlatformTransactionManager transactions,
      ObjectMapper mapper,
      IssuerCompanyClient client,
      ProjectReviewRepository reviews) {
    return new OutboxRelay(
        "broker",
        jdbc,
        new TransactionTemplate(transactions),
        mapper,
        new RelaySettings(
            20,
            10,
            Duration.ofSeconds(5),
            Duration.ofMinutes(10),
            Duration.ofMinutes(2),
            Duration.ofSeconds(5)),
        Set.of(
            EVENT_TYPE,
            PROJECT_REVIEW_STATUS_CHANGED,
            ISSUANCE_APPLICATION_DECIDED,
            PROJECT_OFFERING_LINKED,
            PROJECT_SECURITY_ISSUED),
        new ReviewApplyingSender(client, reviews));
  }
}
