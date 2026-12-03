package com.woncoin.issuer.project.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.idempotency.IdempotencyService;
import com.woncoin.common.security.AuthErrorCode;
import com.woncoin.issuer.auth.repository.UserRepository;
import com.woncoin.issuer.auth.repository.UserRepository.LockedUser;
import com.woncoin.issuer.company.service.CompanyAccessService;
import com.woncoin.issuer.project.dto.CreateProjectRequest;
import com.woncoin.issuer.project.dto.ProjectRegistrationResponse;
import com.woncoin.issuer.project.entity.Project;
import com.woncoin.issuer.project.repository.ProjectRepository;
import java.math.BigDecimal;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ProjectService {

  private static final String ROUTE = "/api/v1/projects";

  private final UserRepository userRepository;
  private final ProjectRepository projectRepository;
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
    return idempotencyService.execute(
        String.valueOf(userId),
        ROUTE,
        key,
        request,
        HttpStatus.CREATED,
        ProjectRegistrationResponse.class,
        () -> create(userId, request));
  }

  private ProjectRegistrationResponse create(long userId, CreateProjectRequest request) {
    companyAccessService.requireMember(userId, request.companyId());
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
