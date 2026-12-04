package com.woncoin.issuer.project.dto;

import com.woncoin.issuer.project.entity.ProjectStatus;

public record ReviewRequestResponse(String reviewId, ProjectStatus status) {}
