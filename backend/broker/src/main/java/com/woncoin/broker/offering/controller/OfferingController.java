package com.woncoin.broker.offering.controller;

import com.woncoin.broker.global.storage.DocumentParts;
import com.woncoin.broker.offering.dto.OfferingRequests.Create;
import com.woncoin.broker.offering.dto.OfferingRequests.Publish;
import com.woncoin.broker.offering.dto.OfferingRequests.SubscriptionFilter;
import com.woncoin.broker.offering.dto.OfferingResponses.Created;
import com.woncoin.broker.offering.dto.OfferingResponses.Published;
import com.woncoin.broker.offering.dto.OfferingResponses.Subscriptions;
import com.woncoin.broker.offering.service.OfferingDocumentService;
import com.woncoin.broker.offering.service.OfferingDocumentService.Kind;
import com.woncoin.broker.offering.service.OfferingDocumentService.Saved;
import com.woncoin.broker.offering.service.OfferingService;
import jakarta.validation.Valid;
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
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartHttpServletRequest;

@RestController
@RequestMapping("/api/v1/offerings")
@RequiredArgsConstructor
public class OfferingController {

  private final OfferingService service;
  private final OfferingDocumentService documents;

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public Created create(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody Create request) {
    return service.create(jwt.getSubject(), key, request);
  }

  @PostMapping("/{id}/publications")
  public Published publish(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody Publish request) {
    return service.publish(jwt.getSubject(), key, id, request);
  }

  @PostMapping(value = "/{id}/filing-results", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public Saved submitFiling(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      MultipartHttpServletRequest request) {
    return documents.upload(
        jwt.getSubject(), key, id, Kind.FILING, DocumentParts.singleFile(request.getFiles("file")));
  }

  @PostMapping(value = "/{id}/disclosures", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public Saved uploadDisclosure(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      MultipartHttpServletRequest request) {
    return documents.upload(
        jwt.getSubject(),
        key,
        id,
        Kind.DISCLOSURE,
        DocumentParts.singleFile(request.getFiles("file")));
  }

  @GetMapping("/{id}/filing-results/file")
  public ResponseEntity<byte[]> filingFile(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return file(jwt, id, Kind.FILING);
  }

  @GetMapping("/filing-results")
  public OfferingDocumentService.Page<OfferingDocumentService.Filing> filings(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(required = false) String status,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size) {
    return documents.filings(jwt.getSubject(), status, page, size);
  }

  @GetMapping("/{id}/filing-results")
  public OfferingDocumentService.Filing filing(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return documents.filing(jwt.getSubject(), id);
  }

  @GetMapping("/publications")
  public OfferingDocumentService.Page<OfferingDocumentService.Publication> publications(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(required = false) String status,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size) {
    return documents.publications(jwt.getSubject(), status, page, size);
  }

  @GetMapping("/{id}/publications")
  public OfferingDocumentService.Publication publication(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return documents.publication(jwt.getSubject(), id);
  }

  @GetMapping("/{id}/disclosures/file")
  public ResponseEntity<byte[]> disclosureFile(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return file(jwt, id, Kind.DISCLOSURE);
  }

  private ResponseEntity<byte[]> file(Jwt jwt, UUID id, Kind kind) {
    return ResponseEntity.ok()
        .contentType(MediaType.APPLICATION_PDF)
        .cacheControl(CacheControl.noStore())
        .headers(headers ->
            headers.setContentDisposition(
                ContentDisposition.attachment().filename(kind.fileName()).build()))
        .body(documents.download(jwt.getSubject(), id, kind));
  }

  @GetMapping("/{id}/subscriptions")
  public Subscriptions subscriptions(
      @AuthenticationPrincipal Jwt jwt,
      @PathVariable UUID id,
      @Valid @ModelAttribute SubscriptionFilter filter) {
    return service.subscriptions(jwt.getSubject(), id, filter);
  }
}
