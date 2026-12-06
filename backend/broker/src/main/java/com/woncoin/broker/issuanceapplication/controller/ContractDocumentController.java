package com.woncoin.broker.issuanceapplication.controller;

import com.woncoin.broker.global.storage.DocumentParts;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.ContractDocument;
import com.woncoin.broker.issuanceapplication.dto.IssuanceApplications.Contracts;
import com.woncoin.broker.issuanceapplication.service.ContractDocumentService;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartHttpServletRequest;

@RestController
@RequestMapping("/api/v1/issuance-applications/{id}")
@RequiredArgsConstructor
public class ContractDocumentController {
  private final ContractDocumentService documents;

  @GetMapping("/contracts")
  public Contracts contracts(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return documents.versions(jwt.getSubject(), id);
  }

  @PostMapping(value = "/contract-documents", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  @ResponseStatus(HttpStatus.CREATED)
  public ContractDocument upload(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      MultipartHttpServletRequest request) {
    if (request.getMultiFileMap().size() != 1) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    return documents.upload(
        jwt.getSubject(), id, key, DocumentParts.singleFile(request.getFiles("file")));
  }

  @GetMapping("/contracts/{contractId}/pdf")
  public ResponseEntity<byte[]> download(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @PathVariable UUID contractId) {
    return pdf(documents.forStaff(jwt.getSubject(), id, contractId));
  }

  public static ResponseEntity<byte[]> pdf(byte[] file) {
    return ResponseEntity.ok()
        .contentType(MediaType.APPLICATION_PDF)
        .cacheControl(CacheControl.noStore())
        .headers(headers ->
            headers.setContentDisposition(
                ContentDisposition.attachment().filename("investment-contract.pdf").build()))
        .body(file);
  }
}
