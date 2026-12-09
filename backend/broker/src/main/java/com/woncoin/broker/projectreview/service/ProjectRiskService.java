package com.woncoin.broker.projectreview.service;

import com.woncoin.broker.global.client.IssuerCompanyClient;
import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.broker.projectreview.dto.ProjectReviews.Document;
import com.woncoin.broker.projectreview.dto.ProjectReviews.RiskDiagnosis;
import com.woncoin.broker.projectreview.repository.ProjectReviewRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class ProjectRiskService {
  private static final Pattern PERSONAL_DETAILS =
      Pattern.compile(
          """
          (?ix)
            [\\p{L}\\p{N}._%+-]+ @ [\\p{L}\\p{N}.-]+ \\. [\\p{L}]{2,}
          | (?<!\\d) \\d{6}[-\\ ]?[1-8]\\d{6} (?!\\d)
          | (?<!\\d) (?:0|\\+82[-\\ ]?0?)(?:1[016789]|2|[3-6]\\d|70)[-.\\ ]?\\d{3,4}[-.\\ ]?\\d{4} (?!\\d)
          | (?: 이름 | 성명 | 대표자명? | 담당자명? | 생년월일 | 여권번호 | 주소 | 국적 | 계좌번호 )
            \\h* [:=：] \\h* [^\\r\\n;,]+
          """);

  private final BrokerStaffAccess staff;
  private final ProjectReviewRepository reviews;
  private final IssuerCompanyClient issuer;
  private final ObjectProvider<ProjectRiskModel> models;

  public RiskDiagnosis diagnose(String actor, UUID reviewId) {
    staff.requireActiveStaff(actor);
    var review =
        reviews
            .find(reviewId)
            .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND))
            .review();
    var types =
        review.documentRefs().stream()
            .map(Document::documentType)
            .filter(Objects::nonNull)
            .distinct()
            .toList();
    if (types.isEmpty()) {
      return new RiskDiagnosis(null, List.of(), List.of("제출 증빙의 종류를 확인해 주세요."));
    }
    var model = models.getIfAvailable();
    if (model == null) {
      throw new BusinessException(CommonErrorCode.SERVICE_UNAVAILABLE);
    }
    var project = issuer.getProject(review.projectId());
    var result =
        model.assess(
            new ProjectRiskModel.Material(
                withoutPersonalDetails(project.summary()),
                withoutPersonalDetails(project.fundingPurpose()),
                project.businessCost(),
                types));
    if (result == null
        || result.sufficient() == null
        || !validText(result.reasons())
        || !validText(result.followUps())) {
      throw new BusinessException(CommonErrorCode.SERVICE_UNAVAILABLE);
    }
    if (!result.sufficient() && !result.followUps().isEmpty()) {
      return new RiskDiagnosis(null, result.reasons(), result.followUps());
    }
    if (!result.sufficient()
        || result.reasons().isEmpty()
        || !validScore(result.businessPlanRisk())
        || !validScore(result.fundingPlanRisk())
        || !validScore(result.evidenceRisk())) {
      throw new BusinessException(CommonErrorCode.SERVICE_UNAVAILABLE);
    }
    int risk = (result.businessPlanRisk() + result.fundingPlanRisk() + result.evidenceRisk()) / 3;
    return new RiskDiagnosis(risk, result.reasons(), result.followUps());
  }

  private static boolean validScore(Integer score) {
    return score != null && score >= 0 && score <= 100;
  }

  private static boolean validText(List<String> items) {
    return items != null
        && items.size() <= 3
        && items.stream().allMatch(item -> item != null && !item.isBlank() && item.length() <= 300);
  }

  private static String withoutPersonalDetails(String text) {
    return PERSONAL_DETAILS.matcher(text).replaceAll("[개인정보 생략]");
  }
}
