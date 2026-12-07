package com.woncoin.issuer.project.repository;

import com.woncoin.issuer.project.entity.ProjectDocument;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProjectDocumentRepository extends JpaRepository<ProjectDocument, UUID> {

  // 테이블에 (사업, 종류, 버전) UNIQUE가 없어 사업 행을 잠근 트랜잭션에서만 부른다.
  @Query(
      value =
          "SELECT COALESCE(MAX(version), -1) + 1 FROM issuer.project_documents"
              + " WHERE project_id = :projectId AND document_type = :documentType",
      nativeQuery = true)
  int nextVersion(@Param("projectId") UUID projectId, @Param("documentType") String documentType);

  Optional<ProjectDocument> findByIdAndProjectId(UUID id, UUID projectId);

  boolean existsByObjectRef(String objectRef);

  List<ProjectDocument> findAllByProjectIdAndIdIn(UUID projectId, Collection<UUID> ids);

  List<ProjectDocument> findAllByProjectIdOrderByUploadedAtDescIdAsc(UUID projectId);
}
