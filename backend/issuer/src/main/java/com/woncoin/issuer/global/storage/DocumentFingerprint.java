package com.woncoin.issuer.global.storage;

import java.util.UUID;

// 멱등 해시에 파일 바이트 대신 넣는다. 경로가 템플릿이라 대상 ID를 넣어야 같은 키를 다른 대상에 쓴 요청을 구분한다.
public record DocumentFingerprint(UUID targetId, String documentType, String checksum, long size) {

  public static DocumentFingerprint of(UUID targetId, Enum<?> documentType, DocumentFile file) {
    return new DocumentFingerprint(targetId, documentType.name(), file.checksum(), file.size());
  }
}
