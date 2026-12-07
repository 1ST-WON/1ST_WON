package com.woncoin.issuer.company.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.issuer.company.dto.CompanyDocumentResponse;
import com.woncoin.issuer.company.entity.CompanyStatus;
import com.woncoin.issuer.company.repository.CompanyDocumentRepository;
import com.woncoin.issuer.company.repository.CompanyRepository;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class CompanyReviewQuery {
  private final CompanyRepository companies;
  private final CompanyDocumentRepository documents;

  public Page list(CompanyStatus status, int page, int size) {
    if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    var request =
        PageRequest.of(
            page, size, Sort.by(Sort.Order.desc("statusChangedAt"), Sort.Order.asc("id")));
    var rows =
        status == null ? companies.findAll(request) : companies.findByStatus(status, request);
    return new Page(
        rows.map(c -> new Entry(c.getId(), c.getStatus(), c.getStatusChangedAt(), c.getName()))
            .getContent(),
        page,
        size,
        rows.getTotalElements());
  }

  public Detail get(UUID id) {
    var company =
        companies.findById(id).orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    return new Detail(
        company.getId(),
        company.getStatus(),
        company.getStatusChangedAt(),
        company.getName(),
        company.getBusinessNumber(),
        company.getRepresentativeName(),
        company.getManagerName(),
        company.getManagerPhone(),
        company.getRegistrationRequestedAt(),
        documents.findByCompanyIdOrderByUploadedAtDescIdAsc(id).stream()
            .map(document ->
                new CompanyDocumentResponse(
                    document.getId().toString(),
                    document.getDocumentType(),
                    document.getVersion(),
                    document.getUploadedAt()))
            .toList());
  }

  public record Page(List<Entry> items, int page, int size, long totalCount) {}

  public record Entry(UUID companyId, CompanyStatus status, Instant updatedAt, String name) {}

  public record Detail(
      UUID companyId,
      CompanyStatus status,
      Instant updatedAt,
      String name,
      String businessNumber,
      String representativeName,
      String managerName,
      String managerPhone,
      Instant requestedAt,
      List<CompanyDocumentResponse> documents) {

    // 연락처가 로그나 예외 메시지에 실리지 않도록 record 기본 toString을 쓰지 않는다.
    @Override
    public String toString() {
      return "Detail[companyId=" + companyId + "]";
    }
  }
}
