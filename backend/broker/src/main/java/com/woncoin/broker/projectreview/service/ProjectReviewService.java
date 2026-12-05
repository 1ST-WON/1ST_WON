package com.woncoin.broker.projectreview.service;

import com.woncoin.broker.global.web.BrokerStaffAccess;
import com.woncoin.broker.projectreview.dto.ProjectReviews.Page;
import com.woncoin.broker.projectreview.dto.ProjectReviews.Review;
import com.woncoin.broker.projectreview.dto.ProjectReviews.Status;
import com.woncoin.broker.projectreview.repository.ProjectReviewRepository;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.exception.CommonErrorCode;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class ProjectReviewService {
  private final ProjectReviewRepository reviews;
  private final BrokerStaffAccess staff;

  public Page list(String actor, Status status, int page, int size) {
    staff.requireActiveStaff(actor);
    if (page < 0 || size < 1 || size > 100) {
      throw new BusinessException(CommonErrorCode.INVALID_INPUT);
    }
    return new Page(reviews.list(status, page, size), page, size, reviews.count(status));
  }

  public Review detail(String actor, UUID reviewId) {
    staff.requireActiveStaff(actor);
    return reviews
        .find(reviewId)
        .orElseThrow(() -> new BusinessException(CommonErrorCode.NOT_FOUND));
  }
}
