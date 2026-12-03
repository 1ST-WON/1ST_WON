package com.woncoin.issuer.company.dto;

import com.woncoin.issuer.company.entity.CompanyDocumentType;
import java.time.Instant;

public record CompanyDocumentResponse(
    String documentId, CompanyDocumentType documentType, int version, Instant uploadedAt) {}
