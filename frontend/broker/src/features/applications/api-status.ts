import { createStatusMapper } from "@/shared/api/status";
import type { ApplicationStatus } from "./types";

/** PROJECT_REVIEW (03_STATUS_CODE) */
export type ApiReviewStatus =
  "RECEIVED" | "UNDER_REVIEW" | "SUPPLEMENT_REQUIRED" | "APPROVED" | "REJECTED";

/**
 * 웹의 PENDING_APPROVAL(승인 대기)은 심사 상태 명세에 없다. 가치평가가 끝나고 직원이 승인 결정만
 * 남은 상태인데, 백엔드는 이때도 UNDER_REVIEW다. 연동 후에는 UNDER_REVIEW와 가치평가
 * 결과(VALUATION APPROVED/REJECTED)가 있는지를 함께 보고 화면에서 구분해야 한다.
 */
export const reviewStatus = createStatusMapper<
  ApiReviewStatus,
  ApplicationStatus
>("사업 심사", {
  RECEIVED: "RECEIVED",
  UNDER_REVIEW: "REVIEW",
  SUPPLEMENT_REQUIRED: "SUPPLEMENT",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
});

/**
 * 웹의 "REVIEW" 하나가 가리키는 백엔드 상태. 승인 대기 탭(PENDING_APPROVAL)도 UNDER_REVIEW로 조회한 뒤
 * 가치평가 유무로 걸러야 한다.
 */
export const REVIEW_LIST_STATUS: Record<ApplicationStatus, ApiReviewStatus> = {
  RECEIVED: "RECEIVED",
  REVIEW: "UNDER_REVIEW",
  SUPPLEMENT: "SUPPLEMENT_REQUIRED",
  PENDING_APPROVAL: "UNDER_REVIEW",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
};
