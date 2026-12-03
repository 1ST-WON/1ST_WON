package com.woncoin.issuer.company.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.idempotency.IdempotencyService;
import com.woncoin.common.security.AuthErrorCode;
import com.woncoin.issuer.auth.repository.UserRepository;
import com.woncoin.issuer.auth.repository.UserRepository.LockedUser;
import com.woncoin.issuer.company.CompanyErrorCode;
import com.woncoin.issuer.company.dto.CompanyRegistrationResponse;
import com.woncoin.issuer.company.dto.CreateCompanyRequest;
import com.woncoin.issuer.company.entity.Company;
import com.woncoin.issuer.company.entity.CompanyMember;
import com.woncoin.issuer.company.repository.CompanyMemberRepository;
import com.woncoin.issuer.company.repository.CompanyRepository;
import lombok.RequiredArgsConstructor;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CompanyService {

  static final int MAX_COMPANIES_PER_USER = 3;

  private static final String ROUTE = "/api/v1/companies";
  private static final String BUSINESS_NUMBER_UNIQUE_CONSTRAINT = "companies_business_number_key";

  private final UserRepository userRepository;
  private final CompanyRepository companyRepository;
  private final CompanyMemberRepository companyMemberRepository;
  private final IdempotencyService idempotencyService;

  @Transactional
  public CompanyRegistrationResponse register(
      long userId, String key, CreateCompanyRequest request) {
    LockedUser user =
        userRepository
            .findByIdForUpdate(userId)
            .orElseThrow(() -> new BusinessException(AuthErrorCode.INVALID_TOKEN));
    if (!user.isActive()) {
      throw new BusinessException(AuthErrorCode.INACTIVE_ACCOUNT);
    }
    return idempotencyService.execute(
        String.valueOf(userId),
        ROUTE,
        key,
        request,
        HttpStatus.CREATED,
        CompanyRegistrationResponse.class,
        () -> create(userId, request));
  }

  private CompanyRegistrationResponse create(long userId, CreateCompanyRequest request) {
    if (companyMemberRepository.countByIdUserId(userId) >= MAX_COMPANIES_PER_USER) {
      throw new BusinessException(CompanyErrorCode.COMPANY_LIMIT_EXCEEDED);
    }
    if (companyRepository.existsByBusinessNumber(request.businessNumber())) {
      throw new BusinessException(CompanyErrorCode.DUPLICATE_BUSINESS_NUMBER);
    }
    Company company = saveCompany(Company.pending(request.businessNumber(), request.name()));
    companyMemberRepository.saveAndFlush(CompanyMember.owner(company.getId(), userId));
    return new CompanyRegistrationResponse(company.getId().toString(), company.getStatus());
  }

  // 미리 조회는 빠른 거절용이다. 다른 사용자의 동시 등록은 둘 다 통과할 수 있어 최종 판정은 DB UNIQUE 제약이 한다.
  private Company saveCompany(Company company) {
    try {
      return companyRepository.saveAndFlush(company);
    } catch (DataIntegrityViolationException e) {
      if (violates(e, BUSINESS_NUMBER_UNIQUE_CONSTRAINT)) {
        throw new BusinessException(CompanyErrorCode.DUPLICATE_BUSINESS_NUMBER, e);
      }
      throw e;
    }
  }

  private static boolean violates(DataIntegrityViolationException e, String constraintName) {
    for (Throwable cause = e; cause != null; cause = cause.getCause()) {
      if (cause instanceof ConstraintViolationException violation) {
        return constraintName.equalsIgnoreCase(violation.getConstraintName());
      }
    }
    return false;
  }
}
