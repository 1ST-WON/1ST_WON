package com.woncoin.issuer.project.dto;

import com.woncoin.issuer.project.entity.ProjectDocumentType;
import java.time.Instant;

public record ProjectDocumentResponse(
    String documentId, ProjectDocumentType documentType, int version, Instant uploadedAt) {}
