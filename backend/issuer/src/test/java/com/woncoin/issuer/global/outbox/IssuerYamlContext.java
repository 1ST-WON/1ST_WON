package com.woncoin.issuer.global.outbox;

import java.io.IOException;
import java.io.UncheckedIOException;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.io.ClassPathResource;

// 실제 application.yml만 읽고 테스트를 돌리는 셸의 환경 변수·시스템 속성은 뺀다. 개발자 PC의 값이 기본값 검사를 가리지 않게 한다.
final class IssuerYamlContext {

  private IssuerYamlContext() {}

  static ApplicationContextRunner runner() {
    return new ApplicationContextRunner()
        .withInitializer(context -> {
          var sources = context.getEnvironment().getPropertySources();
          sources.remove(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME);
          sources.remove(StandardEnvironment.SYSTEM_PROPERTIES_PROPERTY_SOURCE_NAME);
          try {
            new YamlPropertySourceLoader()
                .load("application", new ClassPathResource("application.yml"))
                .forEach(sources::addLast);
          } catch (IOException e) {
            throw new UncheckedIOException(e);
          }
        });
  }
}
