package com.woncoin.issuer.global.storage;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

// 형식은 올릴 때 시그니처로 판별해 키 확장자로 정했으므로 읽을 때는 그 확장자를 따른다. 크기 상한은 업로드와 같다.
@Slf4j
@Component
@RequiredArgsConstructor
public class StoredDocumentReader {

  private final ObjectStorage storage;

  public StoredDocument read(String objectRef) {
    int dot = objectRef.lastIndexOf('.');
    DocumentFormat format =
        DocumentFormat.ofExtension(dot < 0 ? "" : objectRef.substring(dot + 1))
            .orElseThrow(() -> {
              log.error("저장된 객체의 형식을 알 수 없다: key={}", objectRef);
              return new BusinessException(CommonErrorCode.INTERNAL_ERROR);
            });
    return new StoredDocument(storage.get(objectRef, DocumentFile.MAX_SIZE), format);
  }
}
