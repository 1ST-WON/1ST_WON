package com.woncoin.issuer.project.dto;

import com.woncoin.issuer.project.entity.ProjectDocumentType;
import java.time.Instant;
import java.util.List;

// 저장소 참조(object_ref)와 checksum은 Broker 심사용이라 화면 응답에 넣지 않는다.
public record ProjectDocumentListResponse(List<Item> items) {

  public record Item(
      String documentId, ProjectDocumentType documentType, int version, Instant uploadedAt) {}
}
