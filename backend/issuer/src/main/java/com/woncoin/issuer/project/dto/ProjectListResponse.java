package com.woncoin.issuer.project.dto;

import java.util.List;

public record ProjectListResponse(
    List<ProjectSummaryResponse> items, int page, int size, long totalCount) {}
