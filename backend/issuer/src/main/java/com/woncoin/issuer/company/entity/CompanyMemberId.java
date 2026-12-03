package com.woncoin.issuer.company.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import java.io.Serializable;
import java.util.UUID;

@Embeddable
public record CompanyMemberId(
    @Column(name = "company_id") UUID companyId, @Column(name = "user_id") Long userId)
    implements Serializable {}
