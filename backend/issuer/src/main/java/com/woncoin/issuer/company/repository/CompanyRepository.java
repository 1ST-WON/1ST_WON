package com.woncoin.issuer.company.repository;

import com.woncoin.issuer.company.entity.Company;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CompanyRepository extends JpaRepository<Company, UUID> {

  boolean existsByBusinessNumber(String businessNumber);
}
