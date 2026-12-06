package com.woncoin.issuer.project.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.idempotency.IdempotencyService;
import com.woncoin.common.security.AuthErrorCode;
import com.woncoin.issuer.auth.entity.User;
import com.woncoin.issuer.auth.repository.UserRepository;
import com.woncoin.issuer.auth.repository.UserRepository.LockedUser;
import com.woncoin.issuer.company.service.CompanyAccessService;
import com.woncoin.issuer.project.dto.BrokerProjectResponse;
import com.woncoin.issuer.project.dto.CreateProjectRequest;
import com.woncoin.issuer.project.dto.ProjectDetailResponse;
import com.woncoin.issuer.project.dto.ProjectDocumentListResponse;
import com.woncoin.issuer.project.dto.ProjectListResponse;
import com.woncoin.issuer.project.dto.ProjectRegistrationResponse;
import com.woncoin.issuer.project.dto.ProjectSearchCondition;
import com.woncoin.issuer.project.dto.ProjectSummaryResponse;
import com.woncoin.issuer.project.entity.Project;
import com.woncoin.issuer.project.repository.ProjectDocumentRepository;
import com.woncoin.issuer.project.repository.ProjectRepository;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ProjectService {

  private static final String ROUTE = "/api/v1/projects";

  // 최근 등록이 먼저다(ADR-92). 마이그레이션 전 행은 created_at이 모두 같아 id로 순서를 고정한다.
  private static final Sort LIST_SORT = Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("id"));

  private final UserRepository userRepository;
  private final ProjectRepository projectRepository;
  private final ProjectDocumentRepository projectDocumentRepository;
  private final CompanyAccessService companyAccessService;
  private final IdempotencyService idempotencyService;

  @Transactional
  public ProjectRegistrationResponse register(
      long userId, String key, CreateProjectRequest request) {
    LockedUser user =
        userRepository
            .findByIdForUpdate(userId)
            .orElseThrow(() -> new BusinessException(AuthErrorCode.INVALID_TOKEN));
    if (!user.isActive()) {
      throw new BusinessException(AuthErrorCode.INACTIVE_ACCOUNT);
    }
    // 멤버에서 빠진 사용자가 저장된 응답을 다시 받지 못하도록 멱등 기록을 보기 전에 소속부터 확인한다.
    companyAccessService.requireMember(userId, request.companyId());
    return idempotencyService.execute(
        String.valueOf(userId),
        ROUTE,
        key,
        request,
        HttpStatus.CREATED,
        ProjectRegistrationResponse.class,
        () -> create(request));
  }

  @Transactional(readOnly = true)
  public ProjectListResponse list(long userId, ProjectSearchCondition condition) {
    requireActiveUser(userId);
    UUID companyId = condition.companyFilter();
    if (companyId != null) {
      companyAccessService.requireMember(userId, companyId);
    }
    Page<Project> projects =
        projectRepository.findAllOfMember(
            userId,
            condition.statusFilter(),
            companyId,
            PageRequest.of(condition.pageNumber(), condition.pageSize(), LIST_SORT));
    return new ProjectListResponse(
        projects.map(ProjectService::toSummary).getContent(),
        condition.pageNumber(),
        condition.pageSize(),
        projects.getTotalElements());
  }

  @Transactional(readOnly = true)
  public ProjectDetailResponse detail(long userId, UUID projectId) {
    Project project = memberProject(userId, projectId);
    return new ProjectDetailResponse(
        project.getId().toString(),
        project.getCompanyId().toString(),
        project.getName(),
        project.getSummary(),
        project.getFundingPurpose(),
        project.getBusinessCost().toPlainString(),
        project.getStatus(),
        idOrNull(project.getOfferingId()),
        idOrNull(project.getSecurityId()),
        idOrNull(project.getIssuanceApplicationId()));
  }

  @Transactional(readOnly = true)
  public ProjectDocumentListResponse documents(long userId, UUID projectId) {
    memberProject(userId, projectId);
    return new ProjectDocumentListResponse(
        projectDocumentRepository.findAllByProjectIdOrderByUploadedAtDescIdAsc(projectId).stream()
            .map(document ->
                new ProjectDocumentListResponse.Item(
                    document.getId().toString(),
                    document.getDocumentType(),
                    document.getVersion(),
                    document.getUploadedAt()))
            .toList());
  }

  @Transactional(readOnly = true)
  public BrokerProjectResponse detailForBroker(UUID projectId) {
    Project project =
        projectRepository
            .findById(projectId)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    return new BrokerProjectResponse(
        project.getId(),
        project.getCompanyId(),
        project.getName(),
        project.getSummary(),
        project.getFundingPurpose(),
        project.getBusinessCost().toPlainString());
  }

  @Transactional(readOnly = true)
  public BrokerProjectResponse.NamesList namesForBroker(List<UUID> projectIds) {
    if (projectIds.isEmpty() || projectIds.size() > 100) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    return new BrokerProjectResponse.NamesList(projectRepository.findNamesForBroker(projectIds));
  }

  private Project memberProject(long userId, UUID projectId) {
    requireActiveUser(userId);
    Project project =
        projectRepository
            .findById(projectId)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    companyAccessService.requireMember(userId, project.getCompanyId());
    return project;
  }

  private void requireActiveUser(long userId) {
    User user =
        userRepository
            .findById(userId)
            .orElseThrow(() -> new BusinessException(AuthErrorCode.INVALID_TOKEN));
    if (!user.isActive()) {
      throw new BusinessException(AuthErrorCode.INACTIVE_ACCOUNT);
    }
  }

  // 연결 ID는 Broker 연결 통보를 받기 전까지 비어 있다.
  private static ProjectSummaryResponse toSummary(Project project) {
    return new ProjectSummaryResponse(
        project.getId().toString(),
        project.getName(),
        project.getStatus(),
        idOrNull(project.getOfferingId()),
        idOrNull(project.getSecurityId()));
  }

  private static String idOrNull(UUID id) {
    return id == null ? null : id.toString();
  }

  private ProjectRegistrationResponse create(CreateProjectRequest request) {
    companyAccessService.requireApproved(request.companyId());
    Project project =
        projectRepository.saveAndFlush(
            Project.draft(
                request.companyId(),
                request.name(),
                request.summary(),
                request.fundingPurpose(),
                new BigDecimal(request.businessCost())));
    return new ProjectRegistrationResponse(project.getId().toString(), project.getStatus());
  }
}
