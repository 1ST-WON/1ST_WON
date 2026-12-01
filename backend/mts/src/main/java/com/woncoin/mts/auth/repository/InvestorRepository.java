package com.woncoin.mts.auth.repository;

import com.woncoin.mts.auth.entity.Investor;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface InvestorRepository extends JpaRepository<Investor, Long> {

  @Query(value = "SELECT nextval('mts.investors_customer_code_seq')", nativeQuery = true)
  long nextCustomerCodeSequence();
}
