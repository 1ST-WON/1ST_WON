package com.woncoin.issuer.report.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.common.security.AuthErrorCode;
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

  // Broker를 부르기 전에 확인해 비활성·없는 사용자의 요청이 Broker까지 가지 않게 한다.
  @Transactional(readOnly = true)
  public void requireActiveUser(long userId) {
    User user =
        users
            .findById(userId)
            .orElseThrow(() -> new BusinessException(AuthErrorCode.INVALID_TOKEN));
    if (!user.isActive()) {
      throw new BusinessException(AuthErrorCode.INACTIVE_ACCOUNT);
    }
  }

  // 없는 사업과 남의 사업을 같은 404로 숨긴다.
  @Transactional(readOnly = true)
  public void requireProject(long userId, UUID projectId) {
    UUID companyId =
        projects
            .findById(projectId)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND))
            .getCompanyId();
    companies.requireMember(userId, companyId);
  }
}
