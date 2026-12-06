package com.woncoin.issuer.project.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.idempotency.IdempotencyService;
import com.woncoin.common.security.AuthErrorCode;
import com.woncoin.issuer.auth.entity.User;
import com.woncoin.issuer.auth.repository.UserRepository;
import com.woncoin.issuer.auth.repository.UserRepository.LockedUser;
import com.woncoin.issuer.company.service.CompanyAccessService;
import com.woncoin.issuer.global.storage.DocumentFile;
import com.woncoin.issuer.global.storage.DocumentFingerprint;
import com.woncoin.issuer.global.storage.UploadedObject;
import com.woncoin.issuer.project.dto.ProjectDocumentResponse;
import com.woncoin.issuer.project.entity.Project;
import com.woncoin.issuer.project.entity.ProjectDocument;
import com.woncoin.issuer.project.entity.ProjectDocumentType;
import com.woncoin.issuer.project.entity.ProjectStatus;
import com.woncoin.issuer.project.repository.ProjectDocumentRepository;
import com.woncoin.issuer.project.repository.ProjectRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

// 심사에 낸 뒤에는 제출한 증빙이 바뀌지 않도록 작성 중·보완 요청·반려된 사업에만 받는다.
// 반려된 사업은 새 서류를 올려 새 심사로 다시 신청한다(CEO-006). 올려도 사업 상태는 바뀌지 않고 버전만 늘어난다.
// 사업 상태는 새 요청에만 적용해야 같은 키 재요청이 처음 결과를 받으므로, 멱등 처리 뒤 저장 단계에서만 본다.
@Service
@RequiredArgsConstructor
public class ProjectDocumentRecorder {

  private static final String ROUTE = "/api/v1/projects/{id}/documents";
  private static final Set<String> UPLOADABLE_STATUSES =
      Set.of(
          ProjectStatus.DRAFT.name(),
          ProjectStatus.SUPPLEMENT_REQUIRED.name(),
          ProjectStatus.REJECTED.name());

  private final UserRepository userRepository;
  private final ProjectRepository projectRepository;
  private final ProjectDocumentRepository projectDocumentRepository;
  private final CompanyAccessService companyAccessService;
  private final IdempotencyService idempotencyService;
  private final Clock clock;

  @Transactional(readOnly = true)
  public void checkUploadable(long userId, UUID projectId) {
    User user =
        userRepository
            .findById(userId)
            .orElseThrow(() -> new BusinessException(AuthErrorCode.INVALID_TOKEN));
    if (!user.isActive()) {
      throw new BusinessException(AuthErrorCode.INACTIVE_ACCOUNT);
    }
    requireMemberProject(userId, projectId);
  }

  // 저장 트랜잭션과 별개의 새 읽기로, 커밋 결과가 불명확할 때 객체를 지워도 되는지 판단한다.
  @Transactional(readOnly = true)
  public boolean isReferenced(String objectRef) {
    return projectDocumentRepository.existsByObjectRef(objectRef);
  }

  @Transactional
  public ProjectDocumentResponse record(
      long userId,
      String key,
      UUID projectId,
      ProjectDocumentType type,
      DocumentFile file,
      UploadedObject object) {
    LockedUser user =
        userRepository
            .findByIdForUpdate(userId)
            .orElseThrow(() -> new BusinessException(AuthErrorCode.INVALID_TOKEN));
    if (!user.isActive()) {
      throw new BusinessException(AuthErrorCode.INACTIVE_ACCOUNT);
    }
    requireMemberProject(userId, projectId);
    return idempotencyService.execute(
        String.valueOf(userId),
        ROUTE,
        key,
        DocumentFingerprint.of(projectId, type, file),
        HttpStatus.CREATED,
        ProjectDocumentResponse.class,
        () -> save(userId, projectId, type, file, object));
  }

  // 없는 사업과 남의 사업을 같은 404로 숨긴다.
  private void requireMemberProject(long userId, UUID projectId) {
    Project project =
        projectRepository
            .findById(projectId)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    companyAccessService.requireMember(userId, project.getCompanyId());
  }

  // DB가 마이크로초까지 저장해 응답 값과 저장 값이 같도록 자른다.
  private ProjectDocumentResponse save(
      long userId,
      UUID projectId,
      ProjectDocumentType type,
      DocumentFile file,
      UploadedObject object) {
    requireUploadable(
        projectRepository
            .findStatusByIdForNoKeyUpdate(projectId)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND)));
    int version = projectDocumentRepository.nextVersion(projectId, type.name());
    ProjectDocument document =
        projectDocumentRepository.saveAndFlush(
            ProjectDocument.uploaded(
                projectId,
                type,
                version,
                object.key(),
                file.checksum(),
                Instant.now(clock).truncatedTo(ChronoUnit.MICROS),
                userId));
    object.markSaved();
    return new ProjectDocumentResponse(
        document.getId().toString(), type, version, document.getUploadedAt());
  }

  private static void requireUploadable(String status) {
    if (!UPLOADABLE_STATUSES.contains(status)) {
      throw new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION);
    }
  }
}
