package com.woncoin.broker.projectreview.service;

import com.woncoin.broker.projectreview.dto.ProjectReviews.DocumentType;
import java.util.List;

public interface ProjectRiskModel {
  Assessment assess(Material material);

  record Material(
      String summary,
      String fundingPurpose,
      String businessCost,
      List<DocumentType> documentTypes) {}

  record Assessment(
      Boolean sufficient,
      Integer businessPlanRisk,
      Integer fundingPlanRisk,
      Integer evidenceRisk,
      List<String> reasons,
      List<String> followUps) {}
}
