package com.woncoin.issuer.company.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "company_documents", schema = "issuer")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class CompanyDocument {

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  private UUID id;

  @Column(name = "company_id", nullable = false)
  private UUID companyId;

  @Enumerated(EnumType.STRING)
  @Column(name = "document_type", nullable = false)
  private CompanyDocumentType documentType;

  @Column(nullable = false)
  private int version;

  @Column(name = "object_ref", nullable = false)
  private String objectRef;

  @Column(nullable = false)
  private String checksum;

  @Column(name = "uploaded_at", nullable = false)
  private Instant uploadedAt;

  @Column(name = "uploaded_by", nullable = false)
  private Long uploadedBy;

  private CompanyDocument(
      UUID companyId,
      CompanyDocumentType documentType,
      int version,
      String objectRef,
      String checksum,
      Instant uploadedAt,
      Long uploadedBy) {
    this.companyId = companyId;
    this.documentType = documentType;
    this.version = version;
    this.objectRef = objectRef;
    this.checksum = checksum;
    this.uploadedAt = uploadedAt;
    this.uploadedBy = uploadedBy;
  }

  public static CompanyDocument uploaded(
      UUID companyId,
      CompanyDocumentType documentType,
      int version,
      String objectRef,
      String checksum,
      Instant uploadedAt,
      Long uploadedBy) {
    return new CompanyDocument(
        companyId, documentType, version, objectRef, checksum, uploadedAt, uploadedBy);
  }
}
