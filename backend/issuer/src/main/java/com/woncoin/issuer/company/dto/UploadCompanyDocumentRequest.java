package com.woncoin.issuer.company.dto;

import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import com.woncoin.issuer.company.entity.CompanyDocumentType;
import com.woncoin.issuer.global.storage.DocumentFile;
import com.woncoin.issuer.global.storage.DocumentParts;
import jakarta.servlet.http.Part;
import java.util.Arrays;
import java.util.List;
import org.springframework.web.multipart.MultipartFile;

// enum 변환기는 앞뒤 공백을 지우므로 문자열 그대로 이름과 정확히 같은지 본다.
public record UploadCompanyDocumentRequest(CompanyDocumentType documentType, DocumentFile file) {

  public static UploadCompanyDocumentRequest from(
      List<MultipartFile> files, List<Part> documentTypes) {
    String documentType = DocumentParts.singleText(documentTypes);
    CompanyDocumentType type =
        Arrays.stream(CompanyDocumentType.values())
            .filter(value -> value.name().equals(documentType))
            .findFirst()
            .orElseThrow(() -> new BusinessException(CommonErrorCode.INVALID_INPUT));
    return new UploadCompanyDocumentRequest(type, DocumentParts.singleFile(files));
  }
}
