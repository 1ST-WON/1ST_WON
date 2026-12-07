package com.woncoin.issuer.company.dto;

import java.util.List;

// 저장소 참조(object_ref)·checksum·업로더는 화면 응답에 넣지 않는다. 원본 파일명은 저장하지 않는다.
public record CompanyDocumentListResponse(List<CompanyDocumentResponse> items) {}
