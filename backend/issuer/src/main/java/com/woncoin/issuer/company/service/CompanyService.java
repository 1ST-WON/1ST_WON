package com.woncoin.issuer.company.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.idempotency.IdempotencyService;
import com.woncoin.common.integration.OutboxWriter;
import com.woncoin.common.security.AuthErrorCode;
import com.woncoin.issuer.auth.entity.User;
import com.woncoin.issuer.auth.repository.UserRepository;
import com.woncoin.issuer.auth.repository.UserRepository.LockedUser;
import com.woncoin.issuer.company.CompanyErrorCode;
import com.woncoin.issuer.company.dto.CompanyDocumentListResponse;
import com.woncoin.issuer.company.dto.CompanyDocumentResponse;
import com.woncoin.issuer.company.dto.CompanyListResponse;
import com.woncoin.issuer.company.dto.CompanyRegistrationRequestedEvent;
import com.woncoin.issuer.company.dto.CompanyRegistrationResponse;
import com.woncoin.issuer.company.dto.CompanyRegistrationStatusResponse;
import com.woncoin.issuer.company.dto.CreateCompanyRequest;
import com.woncoin.issuer.company.dto.RegistrationRequestResponse;
import com.woncoin.issuer.company.entity.Company;
import com.woncoin.issuer.company.entity.CompanyMember;
import com.woncoin.issuer.company.entity.CompanyStatus;
import com.woncoin.issuer.company.repository.CompanyDocumentRepository;
import com.woncoin.issuer.company.repository.CompanyMemberRepository;
import com.woncoin.issuer.company.repository.CompanyRepository;
import com.woncoin.issuer.global.outbox.IssuerEventTypes;
import com.woncoin.issuer.global.paging.PageCondition;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CompanyService {

  static final int MAX_COMPANIES_PER_USER = 3;

  private static final String ROUTE = "/api/v1/companies";
  private static final String REGISTRATION_REQUEST_ROUTE =
      "/api/v1/companies/{companyId}/registration-requests";
  private static final String BUSINESS_NUMBER_UNIQUE_CONSTRAINT = "companies_business_number_key";

  private final UserRepository userRepository;
  private final CompanyRepository companyRepository;
  private final CompanyDocumentRepository companyDocumentRepository;
  private final CompanyMemberRepository companyMemberRepository;
  private final IdempotencyService idempotencyService;
  private final CompanyAccessService companyAccessService;
  private final OutboxWriter outboxWriter;
  private final Clock clock;

  @Transactional
  public CompanyRegistrationResponse register(
      long userId, String key, CreateCompanyRequest request) {
    requireActiveForUpdate(userId);
    return idempotencyService.execute(
        String.valueOf(userId),
        ROUTE,
        key,
        request,
        HttpStatus.CREATED,
        CompanyRegistrationResponse.class,
        () -> create(userId, request));
  }

  // 반려된 기업만 같은 기업을 PENDING으로 되돌려 다시 승인을 요청한다(ADR-92). 사업자등록번호가 UNIQUE라 새로 등록할 수 없다.
  @Transactional
  public RegistrationRequestResponse requestRegistration(long userId, String key, UUID companyId) {
    requireActiveForUpdate(userId);
    companyAccessService.requireMember(userId, companyId);
    return idempotencyService.execute(
        String.valueOf(userId),
        REGISTRATION_REQUEST_ROUTE,
        key,
        Map.of("companyId", companyId),
        HttpStatus.ACCEPTED,
        RegistrationRequestResponse.class,
        () -> requestAgain(companyId));
  }

  private void requireActive(long userId) {
    User user =
        userRepository
            .findById(userId)
            .orElseThrow(() -> new BusinessException(AuthErrorCode.INVALID_TOKEN));
    if (!user.isActive()) {
      throw new BusinessException(AuthErrorCode.INACTIVE_ACCOUNT);
    }
  }

  @Transactional(readOnly = true)
  public CompanyListResponse list(long userId, PageCondition condition) {
    requireActive(userId);
    var page =
        companyRepository.findOfMember(
            userId, PageRequest.of(condition.pageNumber(), condition.pageSize()));
    return new CompanyListResponse(
        page.map(c -> new CompanyListResponse.Item(c.getId(), c.getName(), c.getStatus()))
            .getContent(),
        page.getNumber(),
        page.getSize(),
        page.getTotalElements());
  }

  @Transactional(readOnly = true)
  public CompanyRegistrationStatusResponse registration(long userId, UUID companyId) {
    requireActive(userId);
    companyAccessService.requireMember(userId, companyId);
    Company company =
        companyRepository
            .findById(companyId)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    return new CompanyRegistrationStatusResponse(
        company.getId().toString(),
        company.getStatus(),
        company.getReviewReason(),
        company.getStatusChangedAt());
  }

  @Transactional(readOnly = true)
  public CompanyDocumentListResponse documents(long userId, UUID companyId) {
    requireActive(userId);
    companyAccessService.requireMember(userId, companyId);
    return new CompanyDocumentListResponse(
        companyDocumentRepository.findByCompanyIdOrderByUploadedAtDescIdAsc(companyId).stream()
            .map(document ->
                new CompanyDocumentResponse(
                    document.getId().toString(),
                    document.getDocumentType(),
                    document.getVersion(),
                    document.getUploadedAt()))
            .toList());
  }

  // Broker 승인 결과 편지를 반영한다. 지금 기다리는 요청의 결과가 아니면 바꾸지 않고 false를 돌려준다.
  @Transactional(propagation = Propagation.MANDATORY)
  public boolean applyRegistrationDecision(
      UUID companyId, CompanyStatus decision, String reason, Instant requestedAt) {
    Optional<Company> found = companyRepository.findByIdForUpdate(companyId);
    if (found.isEmpty() || !found.get().awaitsDecisionOn(requestedAt)) {
      return false;
    }
    found.get().decide(decision, reason, now());
    companyRepository.flush();
    return true;
  }

  private CompanyRegistrationResponse create(long userId, CreateCompanyRequest request) {
    if (companyMemberRepository.countByIdUserId(userId) >= MAX_COMPANIES_PER_USER) {
      throw new BusinessException(CompanyErrorCode.COMPANY_LIMIT_EXCEEDED);
    }
    if (companyRepository.existsByBusinessNumber(request.businessNumber())) {
      throw new BusinessException(CompanyErrorCode.DUPLICATE_BUSINESS_NUMBER);
    }
    Company company =
        saveCompany(
            Company.pending(
                request.businessNumber(),
                request.name(),
                request.representativeName(),
                request.managerName(),
                request.managerPhone(),
                now()));
    companyMemberRepository.saveAndFlush(CompanyMember.owner(company.getId(), userId));
    sendRegistrationRequested(company);
    return new CompanyRegistrationResponse(company.getId().toString(), company.getStatus());
  }

  private RegistrationRequestResponse requestAgain(UUID companyId) {
    Company company =
        companyRepository
            .findByIdForUpdate(companyId)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    if (!company.isRejected()) {
      throw new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION);
    }
    company.requestRegistrationAgain(now());
    companyRepository.flush();
    sendRegistrationRequested(company);
    return new RegistrationRequestResponse(
        company.getId().toString(), company.getStatus(), company.getStatusChangedAt());
  }

  private void sendRegistrationRequested(Company company) {
    outboxWriter.append(
        IssuerEventTypes.COMPANY_REGISTRATION_REQUESTED,
        company.getId().toString(),
        new CompanyRegistrationRequestedEvent(
            company.getId().toString(),
            company.getName(),
            company.getBusinessNumber(),
            company.getStatusChangedAt()));
  }

  private void requireActiveForUpdate(long userId) {
    LockedUser user =
        userRepository
            .findByIdForUpdate(userId)
            .orElseThrow(() -> new BusinessException(AuthErrorCode.INVALID_TOKEN));
    if (!user.isActive()) {
      throw new BusinessException(AuthErrorCode.INACTIVE_ACCOUNT);
    }
  }

  // DB가 마이크로초까지 저장해 편지의 requestedAt과 저장 값이 같도록 자른다.
  private Instant now() {
    return Instant.now(clock).truncatedTo(ChronoUnit.MICROS);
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
