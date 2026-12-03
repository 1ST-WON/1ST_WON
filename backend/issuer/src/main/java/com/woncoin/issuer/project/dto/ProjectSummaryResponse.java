package com.woncoin.issuer.project.dto;

import com.woncoin.issuer.project.entity.ProjectStatus;

public record ProjectSummaryResponse(
    String projectId, String name, ProjectStatus status, String offeringId, String securityId) {}
