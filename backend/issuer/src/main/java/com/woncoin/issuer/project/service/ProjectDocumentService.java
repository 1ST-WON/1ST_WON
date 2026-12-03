package com.woncoin.issuer.project.service;

import com.woncoin.common.idempotency.IdempotencyService;
import com.woncoin.issuer.global.storage.DocumentFile;
import com.woncoin.issuer.global.storage.DocumentUploader;
import com.woncoin.issuer.project.dto.ProjectDocumentResponse;
import com.woncoin.issuer.project.entity.ProjectDocumentType;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

// 업로드는 저장소 제한 시간 동안 걸릴 수 있어 사용자·사업 행을 잠그기 전에 트랜잭션 밖에서 한다.
// 사용자·소속은 사전 확인에서 걸러 올리지 않는다. 사업 상태는 같은 키 재요청이 처음 결과를 받도록 저장 트랜잭션의
// 새 요청에서만 보므로, 상태가 맞지 않는 새 요청은 올린 뒤 거절되고 올린 객체는 정리된다.
@Service
@RequiredArgsConstructor
public class ProjectDocumentService {

  private static final String DIRECTORY = "project-documents";

  private final ProjectDocumentRecorder recorder;
  private final DocumentUploader documentUploader;

  public ProjectDocumentResponse upload(
      long userId, String key, UUID projectId, ProjectDocumentType type, DocumentFile file) {
    IdempotencyService.requireValidKey(key);
    recorder.checkUploadable(userId, projectId);
    return documentUploader.upload(
        DIRECTORY,
        file,
        object -> recorder.record(userId, key, projectId, type, file, object),
        recorder::isReferenced);
  }
}
