package com.woncoin.issuer.company.controller;

import com.woncoin.issuer.company.entity.CompanyStatus;
import com.woncoin.issuer.company.service.CompanyReviewQuery;
import com.woncoin.issuer.company.service.CompanyReviewQuery.Detail;
import com.woncoin.issuer.company.service.CompanyReviewQuery.Page;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/internal/broker/company-registrations")
@RequiredArgsConstructor
public class InternalCompanyReviewController {
  private final CompanyReviewQuery query;

  @GetMapping
  public Page list(
      @RequestParam(required = false) CompanyStatus status,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size) {
    return query.list(status, page, size);
  }

  @GetMapping("/{id}")
  public Detail get(@PathVariable UUID id) {
    return query.get(id);
  }
}
