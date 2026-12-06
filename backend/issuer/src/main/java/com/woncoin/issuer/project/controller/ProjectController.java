package com.woncoin.issuer.project.controller;

import com.woncoin.issuer.project.dto.CreateProjectRequest;
import com.woncoin.issuer.project.dto.ProjectDetailResponse;
import com.woncoin.issuer.project.dto.ProjectDocumentListResponse;
import com.woncoin.issuer.project.dto.ProjectListResponse;
import com.woncoin.issuer.project.dto.ProjectRegistrationResponse;
import com.woncoin.issuer.project.dto.ProjectSearchCondition;
import com.woncoin.issuer.project.service.ProjectService;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.WebDataBinder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.InitBinder;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ExtendedServletRequestDataBinder;

@RestController
@RequestMapping("/api/v1/projects")
@RequiredArgsConstructor
public class ProjectController {

  private final ProjectService projectService;

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public ProjectRegistrationResponse register(
      @AuthenticationPrincipal Jwt jwt,
      @RequestHeader(value = "Idempotency-Key", required = false) String key,
      @Valid @RequestBody CreateProjectRequest request) {
    return projectService.register(Long.parseLong(jwt.getSubject()), key, request);
  }

  // @ModelAttribute는 같은 이름의 헤더도 바인딩한다. 목록 조건은 쿼리 파라미터에서만 받는다.
  @InitBinder("projectSearchCondition")
  void queryParametersOnly(WebDataBinder binder) {
    ((ExtendedServletRequestDataBinder) binder).setHeaderPredicate(name -> false);
  }

  @GetMapping
  public ProjectListResponse list(
      @AuthenticationPrincipal Jwt jwt, @Valid @ModelAttribute ProjectSearchCondition condition) {
    return projectService.list(Long.parseLong(jwt.getSubject()), condition);
  }

  @GetMapping("/{id}")
  public ProjectDetailResponse detail(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return projectService.detail(Long.parseLong(jwt.getSubject()), id);
  }

  @GetMapping("/{id}/documents")
  public ProjectDocumentListResponse documents(
      @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return projectService.documents(Long.parseLong(jwt.getSubject()), id);
  }
}
