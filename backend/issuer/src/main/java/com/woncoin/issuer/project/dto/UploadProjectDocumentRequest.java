package com.woncoin.issuer.project.dto;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.issuer.global.storage.DocumentFile;
import com.woncoin.issuer.global.storage.DocumentParts;
import com.woncoin.issuer.project.entity.ProjectDocumentType;
import jakarta.servlet.http.Part;
import java.util.Arrays;
import java.util.List;
import org.springframework.web.multipart.MultipartFile;

// enum 변환기는 앞뒤 공백을 지우므로 문자열 그대로 이름과 정확히 같은지 본다.
public record UploadProjectDocumentRequest(ProjectDocumentType documentType, DocumentFile file) {

  public static UploadProjectDocumentRequest from(
      List<MultipartFile> files, List<Part> documentTypes) {
    String documentType = DocumentParts.singleText(documentTypes);
    ProjectDocumentType type =
        Arrays.stream(ProjectDocumentType.values())
            .filter(value -> value.name().equals(documentType))
            .findFirst()
            .orElseThrow(() -> new BusinessException(CommonErrorCode.INVALID_INPUT));
    return new UploadProjectDocumentRequest(type, DocumentParts.singleFile(files));
  }
}
