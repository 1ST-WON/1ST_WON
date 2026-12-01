package com.woncoin.mts;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication(scanBasePackages = {"com.woncoin.mts", "com.woncoin.common"})
public class MtsApplication {

  public static void main(String[] args) {
    SpringApplication.run(MtsApplication.class, args);
  }
}
