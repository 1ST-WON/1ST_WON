package com.woncoin.broker.blockchain.service;

import javax.sql.DataSource;
import net.javacrumbs.shedlock.core.LockProvider;
import net.javacrumbs.shedlock.provider.jdbctemplate.JdbcTemplateLockProvider;
import net.javacrumbs.shedlock.spring.annotation.EnableSchedulerLock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;

@Configuration
@EnableScheduling
@EnableSchedulerLock(defaultLockAtMostFor = "${blockchain.dispatch.lock-at-most}")
@ConditionalOnProperty(name = "blockchain.dispatch.enabled", havingValue = "true")
class DispatchConfiguration {
  @Bean
  LockProvider dispatchLockProvider(DataSource source) {
    return new JdbcTemplateLockProvider(
        JdbcTemplateLockProvider.Configuration.builder()
            .withJdbcTemplate(new JdbcTemplate(source))
            .withTableName("broker.shedlock")
            .usingDbTime()
            .build());
  }
}
