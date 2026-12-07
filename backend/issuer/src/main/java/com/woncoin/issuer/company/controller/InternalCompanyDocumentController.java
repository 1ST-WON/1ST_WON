package com.woncoin.issuer.company.controller;

import com.woncoin.issuer.company.service.CompanyDocumentFileService;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/internal/broker/companies/{companyId}/documents")
@RequiredArgsConstructor
public class InternalCompanyDocumentController {
  private final CompanyDocumentFileService files;

  @GetMapping("/{documentId}/file")
  public ResponseEntity<byte[]> file(@PathVariable UUID companyId, @PathVariable UUID documentId) {
    return files.file(companyId, documentId);
  }
}
