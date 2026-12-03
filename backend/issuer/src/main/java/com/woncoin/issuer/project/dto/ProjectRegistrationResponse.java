package com.woncoin.issuer.project.dto;

import com.woncoin.issuer.project.entity.ProjectStatus;

public record ProjectRegistrationResponse(String projectId, ProjectStatus status) {}
