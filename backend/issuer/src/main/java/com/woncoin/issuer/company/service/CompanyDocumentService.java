package com.woncoin.issuer.company.service;

import com.woncoin.common.idempotency.IdempotencyService;
import com.woncoin.issuer.company.dto.CompanyDocumentResponse;
import com.woncoin.issuer.company.entity.CompanyDocumentType;
import com.woncoin.issuer.global.storage.DocumentFile;
import com.woncoin.issuer.global.storage.DocumentUploader;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

// 업로드는 저장소 제한 시간 동안 걸릴 수 있어 사용자·기업 행을 잠그기 전에 트랜잭션 밖에서 한다.
// 거절될 요청은 사전 확인에서 걸러 올리지 않고, 확인과 저장 사이에 바뀐 조건은 저장 트랜잭션에서 다시 본다.
@Service
@RequiredArgsConstructor
public class CompanyDocumentService {

  private static final String DIRECTORY = "company-documents";

  private final CompanyDocumentRecorder recorder;
  private final DocumentUploader documentUploader;

  public CompanyDocumentResponse upload(
      long userId, String key, UUID companyId, CompanyDocumentType type, DocumentFile file) {
    IdempotencyService.requireValidKey(key);
    recorder.checkUploadable(userId, companyId);
    return documentUploader.upload(
        DIRECTORY,
        file,
        object -> recorder.record(userId, key, companyId, type, file, object),
        recorder::isReferenced);
  }
}
