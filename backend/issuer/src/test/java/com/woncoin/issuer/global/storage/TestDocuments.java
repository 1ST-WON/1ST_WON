package com.woncoin.issuer.global.storage;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.Random;
import org.springframework.mock.web.MockPart;

public final class TestDocuments {

  public static final int MAX_SIZE = 10 * 1024 * 1024;

  private static final byte[] PDF = "%PDF-".getBytes(StandardCharsets.US_ASCII);
  private static final byte[] JPG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0};
  private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A};

  private TestDocuments() {}

  public static byte[] pdf(int size) {
    return withHead(PDF, size, 1);
  }

  public static byte[] pdf(int size, long seed) {
    return withHead(PDF, size, seed);
  }

  public static byte[] jpg(int size) {
    return withHead(JPG, size, 2);
  }

  public static byte[] png(int size) {
    return withHead(PNG, size, 3);
  }

  public static byte[] bytes(String text) {
    return text.getBytes(StandardCharsets.US_ASCII);
  }

  public static MockPart documentType(String value) {
    return new MockPart("documentType", value.getBytes(StandardCharsets.UTF_8));
  }

  public static String sha256(byte[] content) {
    try {
      return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content));
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }

  private static byte[] withHead(byte[] head, int size, long seed) {
    byte[] content = new byte[size];
    new Random(seed).nextBytes(content);
    System.arraycopy(head, 0, content, 0, Math.min(head.length, size));
    return Arrays.copyOf(content, size);
  }
}
