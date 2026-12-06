package com.woncoin.issuer.company.repository;

import com.woncoin.issuer.company.entity.Company;
import com.woncoin.issuer.company.entity.CompanyStatus;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CompanyRepository extends JpaRepository<Company, UUID> {

  @Query(
      "select c from Company c where c.id in (select m.id.companyId from CompanyMember m where m.id.userId = :userId) order by c.id")
  Page<Company> findOfMember(@Param("userId") long userId, Pageable pageable);

  boolean existsByBusinessNumber(String businessNumber);

  Page<Company> findByStatus(CompanyStatus status, Pageable pageable);

  // 승인 결과 반영·재신청이 같은 기업에서 겹치지 않게 행을 잠그고 읽는다.
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("SELECT c FROM Company c WHERE c.id = :id")
  Optional<Company> findByIdForUpdate(@Param("id") UUID id);

  // 상태 확인 뒤 커밋 전에 승인이 취소되지 않도록 공유 잠금으로 읽는다. 자식 행 INSERT의 FK 잠금(KEY SHARE)은 상태 변경을 막지 못한다.
  @Query(value = "SELECT status FROM issuer.companies WHERE id = :id FOR SHARE", nativeQuery = true)
  Optional<String> findStatusByIdForShare(@Param("id") UUID id);

  // 같은 기업의 증빙 버전을 매기는 동안 다른 업로드가 끼어들지 않게 한다. FOR UPDATE가 아니라서 자식 행 INSERT의 FK 잠금(KEY SHARE)과는 겹치지
  // 않는다.
  @Query(
      value = "SELECT id FROM issuer.companies WHERE id = :id FOR NO KEY UPDATE",
      nativeQuery = true)
  Optional<UUID> lockByIdForNoKeyUpdate(@Param("id") UUID id);
}
