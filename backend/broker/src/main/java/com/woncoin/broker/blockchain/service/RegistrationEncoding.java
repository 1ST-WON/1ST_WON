package com.woncoin.broker.blockchain.service;

import static com.woncoin.broker.blockchain.ChainRegistrationErrorCode.INVALID_CONTRACT;
import static com.woncoin.common.exception.CommonErrorCode.INTERNAL_ERROR;

import com.woncoin.common.exception.BusinessException;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

final class RegistrationEncoding {

  private static final int WORD = 64;

  private RegistrationEncoding() {}

  static String sha256(byte[] bytes) {
    try {
      return "0x" + HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
    } catch (NoSuchAlgorithmException exception) {
      throw new BusinessException(INTERNAL_ERROR, exception);
    }
  }

  static String stringArgument(String value) {
    byte[] bytes = value.getBytes(StandardCharsets.UTF_8);
    String hex = HexFormat.of().formatHex(bytes);
    return uintArgument(32)
        + uintArgument(bytes.length)
        + hex
        + "0".repeat((WORD - hex.length() % WORD) % WORD);
  }

  static String addressArgument(String address) {
    return "0".repeat(24) + address.substring(2);
  }

  static String readAddress(String data, int index) {
    String word = readWord(data, index);
    if (!word.startsWith("0".repeat(24))) {
      throw new BusinessException(INVALID_CONTRACT);
    }
    return "0x" + word.substring(24);
  }

  static BigInteger readUint(String data, int index) {
    return new BigInteger(readWord(data, index), 16);
  }

  static String uintArgument(int value) {
    return "%064x".formatted(value);
  }

  private static String readWord(String data, int index) {
    int start = 2 + index * WORD;
    if (data == null || !data.startsWith("0x") || data.length() < start + WORD) {
      throw new BusinessException(INVALID_CONTRACT);
    }
    String word = data.substring(start, start + WORD);
    if (!word.matches("[0-9a-fA-F]{64}")) {
      throw new BusinessException(INVALID_CONTRACT);
    }
    return word.toLowerCase(java.util.Locale.ROOT);
  }
}
