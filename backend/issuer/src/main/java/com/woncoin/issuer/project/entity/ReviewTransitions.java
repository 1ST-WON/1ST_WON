package com.woncoin.issuer.project.entity;

import java.util.EnumSet;
import java.util.Map;
import java.util.Set;

// Broker 심사 결과로 바뀔 수 있는 사업 상태 전이다. 보완 요청 뒤 다시 SUBMITTED로 가는 것은 발행인의 보완 제출(CEO-032)이 한다.
final class ReviewTransitions {

  private static final Map<ProjectStatus, Set<ProjectStatus>> ALLOWED =
      Map.of(
          ProjectStatus.SUBMITTED,
          EnumSet.of(
              ProjectStatus.UNDER_REVIEW,
              ProjectStatus.SUPPLEMENT_REQUIRED,
              ProjectStatus.APPROVED,
              ProjectStatus.REJECTED),
          ProjectStatus.UNDER_REVIEW,
          EnumSet.of(
              ProjectStatus.SUPPLEMENT_REQUIRED, ProjectStatus.APPROVED, ProjectStatus.REJECTED));

  private ReviewTransitions() {}

  static boolean allows(ProjectStatus from, ProjectStatus to) {
    return ALLOWED.getOrDefault(from, Set.of()).contains(to);
  }
}
