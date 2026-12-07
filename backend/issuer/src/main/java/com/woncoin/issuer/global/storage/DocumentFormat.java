package com.woncoin.issuer.global.storage;

import java.util.Arrays;
import java.util.Optional;

// 클라이언트가 보낸 파일명·Content-Type은 꾸밀 수 있어 내용 앞부분만 보고 형식을 정한다.
public enum DocumentFormat {
  PDF("pdf", "application/pdf", new byte[] {'%', 'P', 'D', 'F', '-'}),
  JPG("jpg", "image/jpeg", new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF}),
  PNG("png", "image/png", new byte[] {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A});

  static final int SIGNATURE_LENGTH = 8;

  private final String extension;
  private final String contentType;
  private final byte[] signature;

  DocumentFormat(String extension, String contentType, byte[] signature) {
    this.extension = extension;
    this.contentType = contentType;
    this.signature = signature;
  }

  public String extension() {
    return extension;
  }

  public String contentType() {
    return contentType;
  }

  public static Optional<DocumentFormat> ofExtension(String extension) {
    return Arrays.stream(values()).filter(format -> format.extension.equals(extension)).findFirst();
  }

  static Optional<DocumentFormat> detect(byte[] head) {
    return Arrays.stream(values()).filter(format -> format.matches(head)).findFirst();
  }

  private boolean matches(byte[] head) {
    return head.length >= signature.length
        && Arrays.equals(head, 0, signature.length, signature, 0, signature.length);
  }
}
