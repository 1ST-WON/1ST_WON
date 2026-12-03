package com.woncoin.issuer.project.repository;

import com.woncoin.issuer.project.entity.Project;
import com.woncoin.issuer.project.entity.ProjectStatus;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProjectRepository extends JpaRepository<Project, UUID> {

  @Query(
      "SELECT p FROM Project p"
          + " WHERE p.companyId IN"
          + " (SELECT m.id.companyId FROM CompanyMember m WHERE m.id.userId = :userId)"
          + " AND (:status IS NULL OR p.status = :status)")
  Page<Project> findAllOfMember(
      @Param("userId") Long userId, @Param("status") ProjectStatus status, Pageable pageable);

  // 증빙 버전을 매기는 동안 같은 사업의 다른 업로드와 상태 변경이 끼어들지 않게 잠그면서 상태를 읽는다.
  // FOR UPDATE가 아니라서 자식 행 INSERT의 FK 잠금(KEY SHARE)과는 겹치지 않는다.
  @Query(
      value = "SELECT status FROM issuer.projects WHERE id = :id FOR NO KEY UPDATE",
      nativeQuery = true)
  Optional<String> findStatusByIdForNoKeyUpdate(@Param("id") UUID id);
}
