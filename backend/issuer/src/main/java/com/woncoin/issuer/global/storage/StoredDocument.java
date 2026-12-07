package com.woncoin.issuer.global.storage;

import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

// 원본 파일명은 저장하지 않으므로 내려받는 이름은 종류와 버전으로 만든다. 저장소 키는 응답에 싣지 않는다.
public record StoredDocument(byte[] content, DocumentFormat format) {

  public ResponseEntity<byte[]> toResponse(String documentType, int version) {
    String fileName = documentType + "-v" + version + "." + format.extension();
    return ResponseEntity.ok()
        .contentType(MediaType.parseMediaType(format.contentType()))
        .header(
            HttpHeaders.CONTENT_DISPOSITION,
            ContentDisposition.attachment().filename(fileName).build().toString())
        .cacheControl(CacheControl.noStore())
        .body(content);
  }
}
