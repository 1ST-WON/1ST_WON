package com.woncoin.issuer.company.repository;

import com.woncoin.issuer.company.entity.CompanyMember;
import com.woncoin.issuer.company.entity.CompanyMemberId;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CompanyMemberRepository extends JpaRepository<CompanyMember, CompanyMemberId> {

  long countByIdUserId(Long userId);
}
