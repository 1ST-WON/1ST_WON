package com.woncoin.issuer.company.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.idempotency.IdempotencyService;
import com.woncoin.common.security.AuthErrorCode;
import com.woncoin.issuer.auth.entity.User;
import com.woncoin.issuer.auth.repository.UserRepository;
import com.woncoin.issuer.auth.repository.UserRepository.LockedUser;
import com.woncoin.issuer.company.dto.CompanyDocumentResponse;
import com.woncoin.issuer.company.entity.CompanyDocument;
import com.woncoin.issuer.company.entity.CompanyDocumentType;
import com.woncoin.issuer.company.repository.CompanyDocumentRepository;
import com.woncoin.issuer.company.repository.CompanyRepository;
import com.woncoin.issuer.global.storage.DocumentFile;
import com.woncoin.issuer.global.storage.DocumentFingerprint;
import com.woncoin.issuer.global.storage.UploadedObject;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// 기업 증빙은 심사 전·반려 뒤 다시 낼 때도 필요해 기업 상태와 관계없이 멤버면 받는다.
@Service
@RequiredArgsConstructor
public class CompanyDocumentRecorder {

  private static final String ROUTE = "/api/v1/companies/{companyId}/documents";

  private final UserRepository userRepository;
  private final CompanyRepository companyRepository;
  private final CompanyDocumentRepository companyDocumentRepository;
  private final CompanyAccessService companyAccessService;
  private final IdempotencyService idempotencyService;
  private final Clock clock;

  @Transactional(readOnly = true)
  public void checkUploadable(long userId, UUID companyId) {
    User user =
        userRepository
            .findById(userId)
            .orElseThrow(() -> new BusinessException(AuthErrorCode.INVALID_TOKEN));
    if (!user.isActive()) {
      throw new BusinessException(AuthErrorCode.INACTIVE_ACCOUNT);
    }
    companyAccessService.requireMember(userId, companyId);
  }

  // 저장 트랜잭션과 별개의 새 읽기로, 커밋 결과가 불명확할 때 객체를 지워도 되는지 판단한다.
  @Transactional(readOnly = true)
  public boolean isReferenced(String objectRef) {
    return companyDocumentRepository.existsByObjectRef(objectRef);
  }

  @Transactional
  public CompanyDocumentResponse record(
      long userId,
      String key,
      UUID companyId,
      CompanyDocumentType type,
      DocumentFile file,
      UploadedObject object) {
    LockedUser user =
        userRepository
            .findByIdForUpdate(userId)
            .orElseThrow(() -> new BusinessException(AuthErrorCode.INVALID_TOKEN));
    if (!user.isActive()) {
      throw new BusinessException(AuthErrorCode.INACTIVE_ACCOUNT);
    }
    companyAccessService.requireMember(userId, companyId);
    return idempotencyService.execute(
        String.valueOf(userId),
        ROUTE,
        key,
        DocumentFingerprint.of(companyId, type, file),
        HttpStatus.CREATED,
        CompanyDocumentResponse.class,
        () -> save(userId, companyId, type, file, object));
  }

  // DB가 마이크로초까지 저장해 응답 값과 저장 값이 같도록 자른다.
  private CompanyDocumentResponse save(
      long userId,
      UUID companyId,
      CompanyDocumentType type,
      DocumentFile file,
      UploadedObject object) {
    companyRepository
        .lockByIdForNoKeyUpdate(companyId)
        .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    int version = companyDocumentRepository.nextVersion(companyId, type.name());
    CompanyDocument document =
        companyDocumentRepository.saveAndFlush(
            CompanyDocument.uploaded(
                companyId,
                type,
                version,
                object.key(),
                file.checksum(),
                Instant.now(clock).truncatedTo(ChronoUnit.MICROS),
                userId));
    object.markSaved();
    return new CompanyDocumentResponse(
        document.getId().toString(), type, version, document.getUploadedAt());
  }
}
