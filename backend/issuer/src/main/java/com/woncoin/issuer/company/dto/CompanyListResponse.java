package com.woncoin.issuer.company.dto;

import com.woncoin.issuer.company.entity.CompanyStatus;
import java.util.List;
import java.util.UUID;

public record CompanyListResponse(List<Item> items, int page, int size, long totalCount) {
  public record Item(UUID companyId, String name, CompanyStatus status) {}
}
