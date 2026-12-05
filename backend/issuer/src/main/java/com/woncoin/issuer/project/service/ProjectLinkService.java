package com.woncoin.issuer.project.service;

import com.woncoin.issuer.project.entity.Project;
import com.woncoin.issuer.project.repository.ProjectRepository;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

// Broker 연결 통보(ADR-93)를 사업에 반영한다. 없는 사업이거나 이미 다른 ID가 연결돼 있으면 바꾸지 않고 false를 돌려준다.
@Service
@RequiredArgsConstructor
public class ProjectLinkService {

  private final ProjectRepository projectRepository;

  @Transactional(propagation = Propagation.MANDATORY)
  public boolean linkOffering(UUID projectId, UUID offeringId) {
    return link(projectId, project -> project.linkOffering(offeringId));
  }

  @Transactional(propagation = Propagation.MANDATORY)
  public boolean linkSecurity(UUID projectId, UUID securityId) {
    return link(projectId, project -> project.linkSecurity(securityId));
  }

  private boolean link(UUID projectId, Predicate<Project> change) {
    Optional<Project> found = projectRepository.findByIdForUpdate(projectId);
    if (found.isEmpty() || !change.test(found.get())) {
      return false;
    }
    projectRepository.flush();
    return true;
  }
}
