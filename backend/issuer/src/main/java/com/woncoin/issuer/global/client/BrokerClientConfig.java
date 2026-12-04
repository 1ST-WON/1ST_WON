package com.woncoin.issuer.global.client;

import jakarta.validation.Validator;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(BrokerClientProperties.class)
public class BrokerClientConfig {

  @Bean
  public BrokerIssuerReportClient brokerIssuerReportClient(
      BrokerClientProperties properties, Validator validator) {
    return new BrokerIssuerReportClient(properties, validator);
  }

  @Bean
  public BrokerEventClient brokerEventClient(BrokerClientProperties properties) {
    return new BrokerEventClient(properties);
  }
}
