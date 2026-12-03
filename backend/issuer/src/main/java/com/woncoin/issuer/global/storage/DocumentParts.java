package com.woncoin.issuer.global.storage;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import jakarta.servlet.http.Part;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.web.multipart.MultipartFile;

// 서블릿 파라미터는 쿼리와 폼 필드를 섞어 돌려주므로 파트 목록을 직접 받아 각 이름이 정확히 한 번 왔는지 본다.
public final class DocumentParts {

  private static final int MAX_TEXT_BYTES = 64;

  private DocumentParts() {}

  public static DocumentFile singleFile(List<MultipartFile> files) {
    if (files == null || files.size() != 1 || !DocumentFile.isAcceptable(files.getFirst())) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    return DocumentFile.read(files.getFirst());
  }

  // 허용 값은 짧은 영문 이름뿐이라 앞부분만 읽고, 더 길면 허용 값이 아니다.
  public static String singleText(List<Part> parts) {
    if (parts == null || parts.size() != 1 || parts.getFirst().getSubmittedFileName() != null) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    try (InputStream in = parts.getFirst().getInputStream()) {
      byte[] head = in.readNBytes(MAX_TEXT_BYTES + 1);
      if (head.length > MAX_TEXT_BYTES) {
        throw new BusinessException(CommonErrorCode.INVALID_INPUT);
      }
      return new String(head, StandardCharsets.UTF_8);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }
}
