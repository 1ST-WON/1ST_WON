package com.woncoin.issuer.report.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.issuer.auth.entity.User;
import com.woncoin.issuer.auth.repository.UserRepository;
import com.woncoin.issuer.company.service.CompanyAccessService;
import com.woncoin.issuer.project.repository.ProjectRepository;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ReportAccessService {
  private final UserRepository users;
  private final ProjectRepository projects;
  private final CompanyAccessService companies;

  @Transactional(readOnly = true)
  public void requireProject(long userId, UUID projectId) {
    if (users.findById(userId).filter(User::isActive).isEmpty()) {
      throw new BusinessException(CommonErrorCode.ACCESS_DENIED);
    }
    UUID companyId =
        projects
            .findById(projectId)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND))
            .getCompanyId();
    companies.requireMember(userId, companyId);
  }
}
