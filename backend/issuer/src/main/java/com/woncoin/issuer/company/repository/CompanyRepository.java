package com.woncoin.issuer.company.repository;

import com.woncoin.issuer.company.entity.Company;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CompanyRepository extends JpaRepository<Company, UUID> {

  boolean existsByBusinessNumber(String businessNumber);

  // 상태 확인 뒤 커밋 전에 승인이 취소되지 않도록 공유 잠금으로 읽는다. 자식 행 INSERT의 FK 잠금(KEY SHARE)은 상태 변경을 막지 못한다.
  @Query(value = "SELECT status FROM issuer.companies WHERE id = :id FOR SHARE", nativeQuery = true)
  Optional<String> findStatusByIdForShare(@Param("id") UUID id);
}
