package com.woncoin.broker.blockchain.service;

import static com.woncoin.broker.blockchain.dto.NetworkStatus.OperatorFeeStatus.INSUFFICIENT;
import static com.woncoin.broker.blockchain.dto.NetworkStatus.OperatorFeeStatus.SUFFICIENT;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

import com.woncoin.broker.blockchain.repository.BlockchainQueryRepository;
import java.math.BigInteger;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.core.env.Environment;
import org.springframework.scheduling.annotation.ScheduledAnnotationBeanPostProcessor;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.util.StringUtils;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

@SpringJUnitConfig(BlockchainNetworkStatusSmokeTest.ReadOnlyConfiguration.class)
class BlockchainNetworkStatusSmokeTest {
  private static final String SEPOLIA_CHAIN_ID = "11155111";

  @Autowired private ApplicationContext context;
  @Autowired private Environment environment;
  @Autowired private BlockchainQueryService queries;
  @Autowired private BlockchainQueryRepository repository;

  @Test
  void startsOnlyTheReadOnlyQueryContext() {
    assertReadOnlyContext();
    verifyNoInteractions(repository);
  }

  @Test
  @EnabledIfEnvironmentVariable(named = "WON_SEPOLIA_RPC_SMOKE_ENABLED", matches = "true")
  void readsSepoliaNetworkStatus() {
    assertReadOnlyContext();
    assertThat(StringUtils.hasText(environment.getProperty("BLOCKCHAIN_RPC_URL")))
        .as("BLOCKCHAIN_RPC_URL must be provided")
        .isTrue();
    assertThat(SEPOLIA_CHAIN_ID.equals(environment.getProperty("BLOCKCHAIN_CHAIN_ID")))
        .as("BLOCKCHAIN_CHAIN_ID must be set to Sepolia")
        .isTrue();

    var status = queries.getNetworkStatus();

    assertThat(status.chainId()).isEqualTo(SEPOLIA_CHAIN_ID);
    assertThat(status.latestBlock()).matches("[0-9]+");
    assertThat(status.finalizedBlock()).matches("[0-9]+");
    assertThat(new BigInteger(status.latestBlock()))
        .isGreaterThanOrEqualTo(new BigInteger(status.finalizedBlock()));
    assertThat(status.operatorFeeStatus()).isIn(SUFFICIENT, INSUFFICIENT);
    assertThat(status.writeEnabled()).isEqualTo(status.operatorFeeStatus() == SUFFICIENT);
    verifyNoInteractions(repository);
  }

  private void assertReadOnlyContext() {
    assertThat(queries).isNotNull();
    assertThat(context.getBeanNamesForType(SepoliaRpc.class)).hasSize(1);
    assertThat(context.getBeanNamesForType(DataSource.class)).isEmpty();
    assertThat(context.getBeanNamesForType(DispatchWorker.class)).isEmpty();
    assertThat(context.getBeanNamesForType(ScheduledAnnotationBeanPostProcessor.class)).isEmpty();
  }

  @Configuration(proxyBeanMethods = false)
  @Import({BlockchainQueryService.class, SepoliaRpc.class})
  static class ReadOnlyConfiguration {
    @Bean
    ObjectMapper objectMapper() {
      return JsonMapper.builder().build();
    }

    @Bean
    BlockchainQueryRepository blockchainQueryRepository() {
      return mock(BlockchainQueryRepository.class);
    }
  }
}
