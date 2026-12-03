package com.woncoin.issuer.company.entity;

import jakarta.persistence.Column;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "company_members", schema = "issuer")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class CompanyMember {

  @EmbeddedId private CompanyMemberId id;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false)
  private CompanyMemberRole role;

  private CompanyMember(CompanyMemberId id, CompanyMemberRole role) {
    this.id = id;
    this.role = role;
  }

  public static CompanyMember owner(UUID companyId, Long userId) {
    return new CompanyMember(new CompanyMemberId(companyId, userId), CompanyMemberRole.OWNER);
  }
}
