package com.woncoin.issuer.company.repository;

import com.woncoin.issuer.company.entity.CompanyDocument;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CompanyDocumentRepository extends JpaRepository<CompanyDocument, UUID> {

  // 테이블에 (기업, 종류, 버전) UNIQUE가 없어 기업 행을 잠근 트랜잭션에서만 부른다.
  @Query(
      value =
          "SELECT COALESCE(MAX(version), -1) + 1 FROM issuer.company_documents"
              + " WHERE company_id = :companyId AND document_type = :documentType",
      nativeQuery = true)
  int nextVersion(@Param("companyId") UUID companyId, @Param("documentType") String documentType);

  Optional<CompanyDocument> findByIdAndCompanyId(UUID id, UUID companyId);

  boolean existsByObjectRef(String objectRef);

  List<CompanyDocument> findByCompanyIdOrderByUploadedAtDescIdAsc(UUID companyId);
}
