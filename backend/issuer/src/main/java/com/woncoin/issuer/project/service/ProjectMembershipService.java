package com.woncoin.issuer.project.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.security.AuthErrorCode;
import com.woncoin.issuer.auth.repository.UserRepository;
import com.woncoin.issuer.auth.repository.UserRepository.LockedUser;
import com.woncoin.issuer.company.service.CompanyAccessService;
import com.woncoin.issuer.project.entity.Project;
import com.woncoin.issuer.project.repository.ProjectRepository;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

// 상태를 바꾸는 사업 요청이 멱등 기록을 보기 전에 거치는 확인이다. 멤버에서 빠진 사용자가 저장된 응답을 받지 못하게 하려는 것이다.
@Service
@RequiredArgsConstructor
public class ProjectMembershipService {

  private final UserRepository userRepository;
  private final ProjectRepository projectRepository;
  private final CompanyAccessService companyAccessService;

  // 사용자 행을 잠그고 ACTIVE인지 본 뒤 사업의 기업 ID를 돌려준다. 없는 사업과 남의 사업은 같은 404다.
  @Transactional(propagation = Propagation.MANDATORY)
  public UUID lockMemberProject(long userId, UUID projectId) {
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

  @Transactional(propagation = Propagation.MANDATORY)
  public Project lockProject(UUID projectId) {
    return projectRepository
        .findByIdForUpdate(projectId)
        .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
  }
}
