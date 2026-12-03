package com.woncoin.issuer.project.entity;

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
@Table(name = "project_documents", schema = "issuer")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ProjectDocument {

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  private UUID id;

  @Column(name = "project_id", nullable = false)
  private UUID projectId;

  @Enumerated(EnumType.STRING)
  @Column(name = "document_type", nullable = false)
  private ProjectDocumentType documentType;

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

  private ProjectDocument(
      UUID projectId,
      ProjectDocumentType documentType,
      int version,
      String objectRef,
      String checksum,
      Instant uploadedAt,
      Long uploadedBy) {
    this.projectId = projectId;
    this.documentType = documentType;
    this.version = version;
    this.objectRef = objectRef;
    this.checksum = checksum;
    this.uploadedAt = uploadedAt;
    this.uploadedBy = uploadedBy;
  }

  public static ProjectDocument uploaded(
      UUID projectId,
      ProjectDocumentType documentType,
      int version,
      String objectRef,
      String checksum,
      Instant uploadedAt,
      Long uploadedBy) {
    return new ProjectDocument(
        projectId, documentType, version, objectRef, checksum, uploadedAt, uploadedBy);
  }
}
