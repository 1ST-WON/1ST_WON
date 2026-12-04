package com.woncoin.issuer.company.dto;

import com.woncoin.issuer.company.entity.CompanyStatus;
import java.time.Instant;

public record CompanyRegistrationStatusResponse(
    String companyId, CompanyStatus status, String reason, Instant updatedAt) {}
