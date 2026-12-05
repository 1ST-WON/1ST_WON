package com.woncoin.broker.projectreview.controller;

import com.woncoin.broker.projectreview.dto.ProjectReviews.Page;
import com.woncoin.broker.projectreview.dto.ProjectReviews.Review;
import com.woncoin.broker.projectreview.dto.ProjectReviews.Status;
import com.woncoin.broker.projectreview.service.ProjectReviewService;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/project-reviews")
@RequiredArgsConstructor
public class ProjectReviewController {
  private final ProjectReviewService reviews;

  @GetMapping
  public Page list(
      @AuthenticationPrincipal Jwt jwt,
      @RequestParam(required = false) Status status,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size) {
    return reviews.list(jwt.getSubject(), status, page, size);
  }

  @GetMapping("/{id}")
  public Review detail(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return reviews.detail(jwt.getSubject(), id);
  }
}
