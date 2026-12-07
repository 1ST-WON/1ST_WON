package com.woncoin.issuer.company.controller;

import com.woncoin.issuer.company.dto.CompanyDocumentListResponse;
import com.woncoin.issuer.company.dto.CompanyDocumentResponse;
import com.woncoin.issuer.company.dto.UploadCompanyDocumentRequest;
import com.woncoin.issuer.company.service.CompanyDocumentService;
import com.woncoin.issuer.company.service.CompanyService;
import jakarta.servlet.http.Part;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

// 서블릿 파라미터는 쿼리 문자열도 섞이므로 증빙 정보는 multipart 파트에서만 읽는다.
@RestController
@RequestMapping("/api/v1/companies/{companyId}/documents")
@RequiredArgsConstructor
public class CompanyDocumentController {

  private final CompanyDocumentService companyDocumentService;
  private final CompanyService companyService;

  @GetMapping
  public CompanyDocumentListResponse list(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID companyId) {
    return companyService.documents(Long.parseLong(jwt.getSubject()), companyId);
  }

  @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  @ResponseStatus(HttpStatus.CREATED)
  public CompanyDocumentResponse upload(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @PathVariable UUID companyId,
      @RequestPart("file") List<MultipartFile> file,
      @RequestPart("documentType") List<Part> documentType) {
    UploadCompanyDocumentRequest request = UploadCompanyDocumentRequest.from(file, documentType);
    return companyDocumentService.upload(
        Long.parseLong(jwt.getSubject()), key, companyId, request.documentType(), request.file());
  }
}
