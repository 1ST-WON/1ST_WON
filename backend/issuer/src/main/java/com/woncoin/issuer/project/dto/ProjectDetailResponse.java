package com.woncoin.issuer.project.dto;

import com.woncoin.issuer.project.entity.ProjectStatus;

public record ProjectDetailResponse(
    String projectId,
    String companyId,
    String name,
    String summary,
    String fundingPurpose,
    String businessCost,
    ProjectStatus status,
    String offeringId,
    String securityId,
    String issuanceApplicationId) {}
