package com.woncoin.issuer.project.service;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.issuer.global.storage.StoredDocumentReader;
import com.woncoin.issuer.project.repository.ProjectDocumentRepository;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;

// 저장소 읽기는 제한 시간이 길 수 있어 트랜잭션 없이 한다. 행 조회는 저장소 호출 전에 끝난다.
@Service
@RequiredArgsConstructor
public class ProjectDocumentFileService {

  private final ProjectDocumentRepository documents;
  private final StoredDocumentReader reader;

  public ResponseEntity<byte[]> file(UUID projectId, UUID documentId) {
    var document =
        documents
            .findByIdAndProjectId(documentId, projectId)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
    return reader
        .read(document.getObjectRef())
        .toResponse(document.getDocumentType().name(), document.getVersion());
  }
}
