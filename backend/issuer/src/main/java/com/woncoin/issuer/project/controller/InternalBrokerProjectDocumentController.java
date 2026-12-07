package com.woncoin.issuer.project.controller;

import com.woncoin.issuer.project.service.ProjectDocumentFileService;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/internal/broker/projects/{projectId}/documents")
@RequiredArgsConstructor
public class InternalBrokerProjectDocumentController {
  private final ProjectDocumentFileService files;

  @GetMapping("/{documentId}/file")
  public ResponseEntity<byte[]> file(@PathVariable UUID projectId, @PathVariable UUID documentId) {
    return files.file(projectId, documentId);
  }
}
