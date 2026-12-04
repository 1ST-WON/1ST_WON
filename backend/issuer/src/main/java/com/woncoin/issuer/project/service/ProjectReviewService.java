package com.woncoin.issuer.project.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.idempotency.IdempotencyService;
import com.woncoin.common.integration.OutboxWriter;
import com.woncoin.common.security.AuthErrorCode;
import com.woncoin.issuer.auth.repository.UserRepository;
import com.woncoin.issuer.auth.repository.UserRepository.LockedUser;
import com.woncoin.issuer.company.service.CompanyAccessService;
import com.woncoin.issuer.global.outbox.IssuerEventTypes;
import com.woncoin.issuer.project.dto.ProjectReviewEvent;
import com.woncoin.issuer.project.dto.ReviewRequest;
import com.woncoin.issuer.project.dto.ReviewRequestResponse;
import com.woncoin.issuer.project.dto.ReviewSupplementRequest;
import com.woncoin.issuer.project.entity.Project;
import com.woncoin.issuer.project.entity.ProjectDocument;
import com.woncoin.issuer.project.entity.ProjectStatus;
import com.woncoin.issuer.project.repository.ProjectDocumentRepository;
import com.woncoin.issuer.project.repository.ProjectRepository;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

// 심사 요청·보완 제출은 사업 상태 변경과 Broker로 보낼 편지를 한 트랜잭션에 저장한다(ADR-93). 화면 응답은 "접수됨"(SUBMITTED)이고,
// 심사 결과는 Broker 편지(PROJECT_REVIEW_STATUS_CHANGED)로 나중에 바뀐다.
@Service
@RequiredArgsConstructor
public class ProjectReviewService {

  private static final String REVIEW_REQUEST_ROUTE = "/api/v1/projects/{id}/review-requests";
  private static final String SUPPLEMENT_ROUTE = "/api/v1/projects/{id}/review-supplements";

  private final UserRepository userRepository;
  private final ProjectRepository projectRepository;
  private final ProjectDocumentRepository projectDocumentRepository;
  private final CompanyAccessService companyAccessService;
  private final IdempotencyService idempotencyService;
  private final OutboxWriter outboxWriter;

  @Transactional
  public ReviewRequestResponse requestReview(
      long userId, String key, UUID projectId, ReviewRequest request) {
    UUID companyId = requireMemberProject(userId, projectId);
    return idempotencyService.execute(
        String.valueOf(userId),
        REVIEW_REQUEST_ROUTE,
        key,
        Map.of("projectId", projectId, "documentIds", request.documentIds()),
        HttpStatus.ACCEPTED,
        ReviewRequestResponse.class,
        () -> submitReview(projectId, companyId, request.documentIds()));
  }

  @Transactional
  public ReviewRequestResponse submitSupplement(
      long userId, String key, UUID projectId, ReviewSupplementRequest request) {
    UUID companyId = requireMemberProject(userId, projectId);
    return idempotencyService.execute(
        String.valueOf(userId),
        SUPPLEMENT_ROUTE,
        key,
        Map.of(
            "projectId", projectId,
            "reviewId", request.reviewId(),
            "documentIds", request.documentIds()),
        HttpStatus.ACCEPTED,
        ReviewRequestResponse.class,
        () -> supplement(projectId, companyId, request.reviewId(), request.documentIds()));
  }

  // Broker 심사 결과 편지를 반영한다. 지금 심사가 아니거나 이미 반영한 순번 이하이거나 허용되지 않는 전이면 바꾸지 않고 false를 돌려준다.
  @Transactional(propagation = Propagation.MANDATORY)
  public boolean applyReviewStatus(
      UUID projectId, UUID reviewId, long sequence, ProjectStatus next) {
    Optional<Project> found = projectRepository.findByIdForUpdate(projectId);
    if (found.isEmpty() || !found.get().applyReviewStatus(reviewId, sequence, next)) {
      return false;
    }
    projectRepository.flush();
    return true;
  }

  // 없는 사업과 남의 사업을 같은 404로 숨긴다. 멱등 기록을 보기 전에 확인해 멤버에서 빠진 사용자가 저장된 응답을 받지 못하게 한다.
  private UUID requireMemberProject(long userId, UUID projectId) {
    LockedUser user =
        userRepository
            .findByIdForUpdate(userId)
            .orElseThrow(() -> new BusinessException(AuthErrorCode.INVALID_TOKEN));
    if (!user.isActive()) {
      throw new BusinessException(AuthErrorCode.INACTIVE_ACCOUNT);
    }
    UUID companyId =
        projectRepository
            .findCompanyIdById(projectId)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    companyAccessService.requireMember(userId, companyId);
    return companyId;
  }

  private ReviewRequestResponse submitReview(
      UUID projectId, UUID companyId, List<UUID> documentIds) {
    Project project = lock(projectId);
    if (!project.canRequestReview()) {
      throw new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION);
    }
    List<ProjectReviewEvent.Document> documents = documentsOf(projectId, documentIds);
    UUID reviewId = UUID.randomUUID();
    project.requestReview(reviewId);
    projectRepository.flush();
    send(IssuerEventTypes.PROJECT_REVIEW_REQUESTED, reviewId, projectId, companyId, documents);
    return new ReviewRequestResponse(reviewId.toString(), project.getStatus());
  }

  private ReviewRequestResponse supplement(
      UUID projectId, UUID companyId, UUID reviewId, List<UUID> documentIds) {
    Project project = lock(projectId);
    if (!project.awaitsSupplementFor(reviewId)) {
      throw new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION);
    }
    List<ProjectReviewEvent.Document> documents = documentsOf(projectId, documentIds);
    project.submitSupplement();
    projectRepository.flush();
    send(IssuerEventTypes.PROJECT_REVIEW_SUPPLEMENTED, reviewId, projectId, companyId, documents);
    return new ReviewRequestResponse(reviewId.toString(), project.getStatus());
  }

  private Project lock(UUID projectId) {
    return projectRepository
        .findByIdForUpdate(projectId)
        .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
  }

  // 남의 사업 증빙과 없는 증빙을 구분하지 않고 같은 422로 거절한다. 다른 사업의 증빙 ID가 있는지 알려 주지 않으려는 것이다.
  private List<ProjectReviewEvent.Document> documentsOf(UUID projectId, List<UUID> documentIds) {
    Map<UUID, ProjectDocument> found =
        projectDocumentRepository.findAllByProjectIdAndIdIn(projectId, documentIds).stream()
            .collect(Collectors.toMap(ProjectDocument::getId, Function.identity()));
    if (found.size() != documentIds.size()) {
      throw new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION);
    }
    return documentIds.stream()
        .map(found::get)
        .map(document ->
            new ProjectReviewEvent.Document(
                document.getId().toString(),
                document.getDocumentType(),
                document.getVersion(),
                document.getObjectRef(),
                document.getChecksum()))
        .toList();
  }

  private void send(
      String eventType,
      UUID reviewId,
      UUID projectId,
      UUID companyId,
      List<ProjectReviewEvent.Document> documents) {
    outboxWriter.append(
        eventType,
        projectId.toString(),
        new ProjectReviewEvent(
            reviewId.toString(), projectId.toString(), companyId.toString(), documents));
  }
}
