package com.woncoin.issuer.project.repository;

import com.woncoin.issuer.project.dto.BrokerProjectNames;
import com.woncoin.issuer.project.entity.Project;
import com.woncoin.issuer.project.entity.ProjectStatus;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProjectRepository extends JpaRepository<Project, UUID> {
  @Query(
      """
      SELECT new com.woncoin.issuer.project.dto.BrokerProjectNames(p.id, p.name, c.name)
      FROM Project p JOIN Company c ON c.id = p.companyId WHERE p.id IN :ids
      """)
  List<BrokerProjectNames> findNamesForBroker(@Param("ids") List<UUID> ids);

  @Query(
      "SELECT p FROM Project p"
          + " WHERE p.companyId IN"
          + " (SELECT m.id.companyId FROM CompanyMember m WHERE m.id.userId = :userId)"
          + " AND p.companyId = COALESCE(:companyId, p.companyId)"
          + " AND (:status IS NULL OR p.status = :status)")
  Page<Project> findAllOfMember(
      @Param("userId") Long userId,
      @Param("status") ProjectStatus status,
      @Param("companyId") UUID companyId,
      Pageable pageable);

  // 엔티티를 영속성 컨텍스트에 올리지 않고 소속 확인에 쓸 기업 ID만 읽는다. 뒤에서 잠금 조회로 최신 행을 읽어야 해서다.
  @Query("SELECT p.companyId FROM Project p WHERE p.id = :id")
  Optional<UUID> findCompanyIdById(@Param("id") UUID id);

  // 심사 요청·보완 제출·심사 결과 반영이 같은 사업에서 겹치지 않게 행을 잠그고 읽는다.
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("SELECT p FROM Project p WHERE p.id = :id")
  Optional<Project> findByIdForUpdate(@Param("id") UUID id);

  // 증빙 버전을 매기는 동안 같은 사업의 다른 업로드와 상태 변경이 끼어들지 않게 잠그면서 상태를 읽는다.
  // FOR UPDATE가 아니라서 자식 행 INSERT의 FK 잠금(KEY SHARE)과는 겹치지 않는다.
  @Query(
      value = "SELECT status FROM issuer.projects WHERE id = :id FOR NO KEY UPDATE",
      nativeQuery = true)
  Optional<String> findStatusByIdForNoKeyUpdate(@Param("id") UUID id);
}
