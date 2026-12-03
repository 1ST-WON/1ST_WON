package com.woncoin.issuer.company.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.issuer.company.entity.CompanyMemberId;
import com.woncoin.issuer.company.entity.CompanyStatus;
import com.woncoin.issuer.company.repository.CompanyMemberRepository;
import com.woncoin.issuer.company.repository.CompanyRepository;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

// 기업 단위 권한 검사를 Issuer의 다른 기능이 함께 쓴다. 잠금이 호출한 쪽 트랜잭션 끝까지 유지되도록 기존 트랜잭션에만 참여한다.
@Service
@RequiredArgsConstructor
public class CompanyAccessService {

  private final CompanyRepository companyRepository;
  private final CompanyMemberRepository companyMemberRepository;

  // 멤버가 아닌 사람에게 기업이 있는지 알려 주지 않으려고 없는 기업과 같은 404를 준다.
  @Transactional(propagation = Propagation.MANDATORY)
  public void requireMember(long userId, UUID companyId) {
    if (!companyMemberRepository.existsById(new CompanyMemberId(companyId, userId))) {
      throw new BusinessException(CommonErrorCode.NOT_FOUND);
    }
  }

  @Transactional(propagation = Propagation.MANDATORY)
  public void requireApproved(UUID companyId) {
    String status =
        companyRepository
            .findStatusByIdForShare(companyId)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    if (!CompanyStatus.APPROVED.name().equals(status)) {
      throw new BusinessException(CommonErrorCode.BUSINESS_RULE_VIOLATION);
    }
  }
}
