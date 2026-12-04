package com.woncoin.issuer.global.outbox;

import com.woncoin.common.integration.InboxRecorder;
import com.woncoin.common.integration.OutboxRelay;
import com.woncoin.common.integration.OutboxWriter;
import com.woncoin.common.integration.RelaySettings;
import com.woncoin.issuer.global.client.BrokerEventClient;
import javax.sql.DataSource;
import net.javacrumbs.shedlock.core.LockProvider;
import net.javacrumbs.shedlock.provider.jdbctemplate.JdbcTemplateLockProvider;
import net.javacrumbs.shedlock.spring.annotation.EnableSchedulerLock;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

// 잠금 최대 시간과 배치 실행 시간 상한의 관계는 RelayLockGuard가 시작할 때 확인한다.
@Configuration
@EnableConfigurationProperties(OutboxRelayProperties.class)
@EnableSchedulerLock(defaultLockAtMostFor = "${issuer.outbox.relay.lock-at-most}")
public class OutboxConfig {

  private static final String SCHEMA = "issuer";

  @Bean
  public OutboxWriter outboxWriter(JdbcClient jdbcClient, ObjectMapper objectMapper) {
    return new OutboxWriter(SCHEMA, jdbcClient, objectMapper);
  }

  @Bean
  public InboxRecorder inboxRecorder(JdbcClient jdbcClient) {
    return new InboxRecorder(SCHEMA, jdbcClient);
  }

  @Bean
  public OutboxRelay brokerOutboxRelay(
      JdbcClient jdbcClient,
      PlatformTransactionManager transactionManager,
      ObjectMapper objectMapper,
      OutboxRelayProperties properties,
      BrokerEventClient brokerEventClient) {
    return new OutboxRelay(
        SCHEMA,
        jdbcClient,
        new TransactionTemplate(transactionManager),
        objectMapper,
        new RelaySettings(
            properties.batchSize(),
            properties.maxAttempts(),
            properties.initialBackoff(),
            properties.maxBackoff(),
            properties.batchTimeLimit(),
            properties.dbTimeout()),
        IssuerEventTypes.TO_BROKER,
        brokerEventClient);
  }

  @Bean
  public LockProvider lockProvider(DataSource dataSource) {
    return new JdbcTemplateLockProvider(
        JdbcTemplateLockProvider.Configuration.builder()
            .withJdbcTemplate(new JdbcTemplate(dataSource))
            .withTableName("issuer.shedlock")
            .usingDbTime()
            .build());
  }
}
