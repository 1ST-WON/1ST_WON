package com.woncoin.broker.global.storage;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import org.springframework.web.multipart.MultipartFile;

// 원본 파일명은 개인정보가 들어 있을 수 있어 옮겨 담지 않는다.
public record DocumentFile(byte[] content, DocumentFormat format, String checksum) {

  public static final long MAX_SIZE = 10L * 1024 * 1024;

  public static boolean isPdf(byte[] content) {
    return content.length <= MAX_SIZE
        && DocumentFormat.detect(content).orElse(null) == DocumentFormat.PDF;
  }

  public static boolean isAcceptable(MultipartFile file) {
    if (file == null || file.getSize() < 1 || file.getSize() > MAX_SIZE) {
      return false;
    }
    try (InputStream in = file.getInputStream()) {
      return DocumentFormat.detect(in.readNBytes(DocumentFormat.SIGNATURE_LENGTH))
          .filter(format -> format == DocumentFormat.PDF)
          .isPresent();
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  // 저장소 SDK가 재시도 때 처음부터 다시 읽을 수 있도록 스트림이 아니라 바이트로 읽는다. 크기 상한이 10MiB라 메모리에 둔다.
  public static DocumentFile read(MultipartFile file) {
    if (!isAcceptable(file)) {
      throw new IllegalArgumentException("형식 검사를 통과한 파일만 읽는다.");
    }
    try {
      byte[] content = file.getBytes();
      DocumentFormat format =
          DocumentFormat.detect(content)
              .orElseThrow(() -> new IllegalStateException("검사 뒤 파일 내용이 바뀌었다."));
      return new DocumentFile(content, format, sha256(content));
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  public long size() {
    return content.length;
  }

  private static String sha256(byte[] content) {
    try {
      return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content));
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }
}
