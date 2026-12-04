package com.woncoin.issuer.company.dto;

import java.time.Instant;

// Broker로 보내는 편지 내용이다. 대표자 이름·연락처 같은 개인정보는 넣지 않는다. 사업자등록번호는 기업 식별자라 넣는다.
public record CompanyRegistrationRequestedEvent(
    String companyId, String name, String businessNumber, Instant requestedAt) {}
