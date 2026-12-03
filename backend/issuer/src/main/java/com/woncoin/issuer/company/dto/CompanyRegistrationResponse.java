package com.woncoin.issuer.company.dto;

import com.woncoin.issuer.company.entity.CompanyStatus;

public record CompanyRegistrationResponse(String companyId, CompanyStatus status) {}
