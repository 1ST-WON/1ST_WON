package com.woncoin.broker.offering.controller;

import com.woncoin.broker.offering.service.OfferingDocumentService;
import com.woncoin.broker.offering.service.OfferingService;
import com.woncoin.common.mts.PublicOfferings.Filter;
import com.woncoin.common.mts.PublicOfferings.Offering;
import com.woncoin.common.mts.PublicOfferings.Page;
import com.woncoin.common.mts.PublicOfferings.Status;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/internal/mts/offerings")
@RequiredArgsConstructor
public class PublicOfferingController {

  private final OfferingService offerings;
  private final OfferingDocumentService documents;

  @GetMapping
  public Page list(
      @RequestParam(required = false) Status status,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size) {
    return offerings.publicOfferings(new Filter(status, page, size));
  }

  @GetMapping("/{id}")
  public Offering detail(@PathVariable UUID id) {
    return offerings.publicOffering(id);
  }

  @GetMapping("/{id}/disclosure")
  public ResponseEntity<byte[]> disclosure(@PathVariable UUID id) {
    return ResponseEntity.ok()
        .contentType(MediaType.APPLICATION_PDF)
        .body(documents.downloadPublicDisclosure(id));
  }
}
