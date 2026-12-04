package com.woncoin.issuer.project.dto;

import com.woncoin.issuer.project.entity.ProjectDocumentType;
import java.util.List;

// 심사 요청·보완 제출 편지 내용이다. 원본 파일명과 올린 사용자는 넣지 않는다. objectRef는 저장소 키(uuid.확장자)다.
public record ProjectReviewEvent(
    String reviewId, String projectId, String companyId, List<Document> documents) {

  public record Document(
      String documentId,
      ProjectDocumentType documentType,
      int version,
      String objectRef,
      String checksum) {}
}
