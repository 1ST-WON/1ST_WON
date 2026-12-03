package com.woncoin.issuer.project.controller;

import com.woncoin.issuer.project.dto.ProjectDocumentResponse;
import com.woncoin.issuer.project.dto.UploadProjectDocumentRequest;
import com.woncoin.issuer.project.service.ProjectDocumentService;
import jakarta.servlet.http.Part;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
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
@RequestMapping("/api/v1/projects/{id}/documents")
@RequiredArgsConstructor
public class ProjectDocumentController {

  private final ProjectDocumentService projectDocumentService;

  @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  @ResponseStatus(HttpStatus.CREATED)
  public ProjectDocumentResponse upload(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @PathVariable UUID id,
      @RequestPart("file") List<MultipartFile> file,
      @RequestPart("documentType") List<Part> documentType) {
    UploadProjectDocumentRequest request = UploadProjectDocumentRequest.from(file, documentType);
    return projectDocumentService.upload(
        Long.parseLong(jwt.getSubject()), key, id, request.documentType(), request.file());
  }
}
