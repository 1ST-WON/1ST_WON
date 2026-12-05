package com.woncoin.mts.offering.controller;

import com.woncoin.common.mts.PublicOfferings.Filter;
import com.woncoin.common.mts.PublicOfferings.Offering;
import com.woncoin.common.mts.PublicOfferings.Page;
import com.woncoin.common.mts.PublicOfferings.Status;
import com.woncoin.mts.offering.service.OfferingService;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/offerings")
@RequiredArgsConstructor
public class PublicOfferingController {

  private final OfferingService offerings;

  @GetMapping
  public Page list(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(required = false) Status status,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size) {
    return offerings.publicOfferings(
        Long.parseLong(jwt.getSubject()), new Filter(status, page, size));
  }

  @GetMapping("/{id}")
  public Offering detail(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return offerings.publicOffering(Long.parseLong(jwt.getSubject()), id);
  }

  @GetMapping("/{id}/disclosure")
  public ResponseEntity<byte[]> disclosure(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return ResponseEntity.ok()
        .contentType(MediaType.APPLICATION_PDF)
        .cacheControl(CacheControl.noStore())
        .headers(headers ->
            headers.setContentDisposition(
                ContentDisposition.attachment().filename("disclosure.pdf").build()))
        .body(offerings.disclosure(Long.parseLong(jwt.getSubject()), id));
  }
}
